import { ChartColumn, LogOut, Settings, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import {
  ACCOUNT,
  AUTHOR_LINK,
  initial,
  addressOf,
  SETTINGS,
  SIGN_OUT,
  SIGNED_IN,
  SIGNED_IN_DEVICES,
} from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { SignedInDevices } from '@/components/SignedInDevices'
import { SignOut } from '@/components/SignOut'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

// The account menu holds the session identity, settings, devices and sign-out.
export function AccountMenu() {
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')
  const [apps, setApps] = useState(false)

  // the confirmation sits outside the menu, which unmounts as it closes
  return (
    <SignOut>
      {(start) => (
        <>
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
              <DropdownMenuItem onSelect={() => setApps(true)}>
                <Smartphone />
                {SIGNED_IN_DEVICES}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={start}>
                <LogOut />
                {SIGN_OUT}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <SignedInDevices open={apps} onOpenChange={setApps} />
        </>
      )}
    </SignOut>
  )
}
