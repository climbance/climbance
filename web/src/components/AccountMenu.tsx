import { ChartColumn, LogOut, Settings, UserRound } from 'lucide-react'
import { Link } from 'react-router'

import {
  ACCOUNT,
  AUTHOR_LINK,
  initial,
  addressOf,
  SETTINGS,
  SIGN_OUT,
  SIGNED_IN,
} from '@climb/core'

import { useKnowledge } from '@/knowledge/context'
import { SyncDetails } from '@/components/SyncStatus'
import { SignOut } from '@/components/SignOut'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

// The account menu holds the session identity, settings and sign-out.
export function AccountMenu() {
  const { me, offline, user } = useKnowledge()
  const avatar = me ? initial(me) : <UserRound aria-hidden className="size-4" />

  // the confirmation sits outside the menu, which unmounts as it closes
  return (
    <SignOut>
      {(start) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            {/* the account's initial in Ink: `web-app/pages/shell/` */}
            <Button size="icon" aria-label={ACCOUNT} className="text-meta">
              {avatar}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <span
                aria-hidden
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-meta font-semibold text-primary-foreground"
              >
                {avatar}
              </span>
              <div className="min-w-0">
                <p className="truncate text-body">{!me && offline ? 'Offline' : addressOf(me)}</p>
                <p className="text-meta text-muted-foreground">{user ? SIGNED_IN : null}</p>
              </div>
            </div>
            <div className="px-2 py-1.5"><SyncDetails availability /></div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/settings">
                <Settings />
                {SETTINGS}
              </Link>
            </DropdownMenuItem>
            {me?.author && (
              <DropdownMenuItem asChild>
                <Link to="/author">
                  <ChartColumn />
                  {AUTHOR_LINK}
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={start}>
              <LogOut />
              {SIGN_OUT}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </SignOut>
  )
}
