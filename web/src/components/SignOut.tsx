import { LogOut } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { described, SIGN_OUT, SIGN_OUT_TITLE, signOutWarning, STAY_SIGNED_IN } from '@climb/core'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useKnowledge } from '@/knowledge/context'

// signing out sends the outbox, then deletes the copy. An outbox that cannot
// be sent is named first, so the user decides whether those records are lost:
// `core-package/knowledge/store.md`
export function SignOut({ children }: { children: (start: () => void) => ReactNode }) {
  const { leave } = useKnowledge()
  const [unsent, setUnsent] = useState(0)

  const [failure, setFailure] = useState<string | null>(null)

  async function start(discard = false) {
    setFailure(null)
    try {
      setUnsent(await leave(discard ? 'discard' : 'sync'))
    } catch (error) {
      setFailure(described(error))
    }
  }

  return (
    <>
      {children(() => void start())}
      <AlertDialog open={unsent > 0 || failure !== null} onOpenChange={(open) => {
        if (!open) {
          setUnsent(0)
          setFailure(null)
        }
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{SIGN_OUT_TITLE}</AlertDialogTitle>
            <AlertDialogDescription>{failure ?? signOutWarning(unsent)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{STAY_SIGNED_IN}</AlertDialogCancel>
            {unsent > 0 && (
              <Button variant="destructive" onClick={() => void start(true)}>
                <LogOut />
                {SIGN_OUT}
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
