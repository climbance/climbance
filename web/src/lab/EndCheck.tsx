import { LAB_WORDS } from '@climb/core'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

// asks before an edit that would end a running check. `edit` is the edit, or
// null while none is asked about
export function EndCheck({ edit, onAnswer }: { edit: (() => void) | null; onAnswer: () => void }) {
  const { title, says, stay, go } = LAB_WORDS.check.ends
  return (
    <AlertDialog open={edit !== null} onOpenChange={(open) => !open && onAnswer()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{says}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{stay}</AlertDialogCancel>
          <AlertDialogAction onClick={() => edit?.()}>{go}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
