import { ChartColumn, LogOut, Settings } from 'lucide-react'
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

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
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
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')

  // the confirmation sits outside the menu, which unmounts as it closes
  return (
    <SignOut>
      {(start) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            {/* the account's initial in Ink: `web-app/pages/shell/` */}
            <Button size="icon-sm" aria-label={ACCOUNT} className="text-sm font-semibold">
              {initial(me.data)}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <div className="flex items-center gap-2.5 px-2 py-1.5">
              <span
                aria-hidden
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-meta font-semibold text-primary-foreground"
              >
                {initial(me.data)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-body">{addressOf(me.data)}</p>
                <p className="text-meta text-muted-foreground">{SIGNED_IN}</p>
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/settings">
                <Settings />
                {SETTINGS}
              </Link>
            </DropdownMenuItem>
            {me.data?.author && (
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
