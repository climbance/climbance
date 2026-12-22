import { Link, Navigate, useSearchParams } from 'react-router'

import {
  BRAND_NAME,
  continueWith,
  devLoginAs,
  BRAND_LINE,
  LOGIN_INTRO,
  NO_SIGN_IN,
  refusal,
  PRIVACY_LINK,
  PRIVACY_NOTE,
  TERMS_LINK,
  SIGN_IN_TITLE,
  SYMBOL_STANDING_VIEWBOX,
  OF,
} from '@climb/core'

import { api, PRIVACY, TERMS } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { homeOf } from '@/lib/features'
import { BrandSymbol, Logo } from '@/components/Brand'
import { ErrorLine } from '@/components/ErrorLine'
import { InstallApp } from '@/components/InstallApp'
import { Loaded } from '@/components/Loaded'
import { ProviderIcon } from '@/components/ProviderIcon'
import { Button } from '@/components/ui/button'

export function LoginPage() {
  const offered = useLoaded((signal) => api.GET('/api/sign-in', { signal }), 'sign-in')
  const [search] = useSearchParams()
  const refused = search.get('refused')
  const providers = offered.data?.providers.length ?? 0
  // a 401 here is the expected answer, and the client leaves this page be
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')

  if (me.data) return <Navigate replace to={homeOf(me.data.features)} />
  // the form waits for the session's answer, so a signed-in user never sees it
  const form = me.error === undefined ? { retry: offered.retry } : offered

  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] md:grid-cols-2 md:grid-rows-1">
      <div className="flex flex-col bg-brand-wash px-gutter py-6 md:px-10 md:pt-10 md:pb-0">
        <Logo className="h-7 self-start" label={BRAND_NAME} />
        {/* not a heading: the form's title is the page's h1, so on a phone
            the line steps down to the body role */}
        <p className="mt-2 text-body font-medium text-brand-deep md:mt-14 md:text-[clamp(2rem,3.4vw,3rem)] md:leading-[1.05] md:font-semibold md:tracking-[-0.035em]">
          {BRAND_LINE}
        </p>
        {/* absolute, so a short window shrinks the symbol under the line
            rather than pushing the column taller */}
        <div className="relative mt-8 hidden min-h-0 flex-1 md:block">
          <BrandSymbol
            viewBox={SYMBOL_STANDING_VIEWBOX}
            preserve="xMaxYMax meet"
            className="absolute right-0 bottom-0 h-full max-h-100 w-full text-brand"
          />
        </div>
      </div>

      <div className="flex justify-center px-gutter pt-8 pb-12 md:items-center md:py-12">
        <main className="w-full max-w-form space-y-6">
          <div className="space-y-2">
            <h1 className="text-headline">{SIGN_IN_TITLE}</h1>
            {providers > 0 && <p className="text-body text-muted-foreground">{LOGIN_INTRO}</p>}
          </div>

          {refused !== null && <ErrorLine>{refusal(refused)}</ErrorLine>}

          <Loaded
            of={OF.signIn}
            state={form}
            blank={NO_SIGN_IN}
            blankWhen={(one) => one.providers.length === 0 && one.dev_login === null}
          >
            {(offered) => (
              <div className="space-y-6">
                {offered.providers.length > 0 && (
                  <div className="space-y-3">
                    {/* plain links, not the router's: each leaves the app for
                        the API, which answers with a redirect */}
                    {/* on the card colour, so each stands off the page */}
                    {offered.providers.map((provider) => (
                      <Button
                        key={provider}
                        variant="outline"
                        size="hero"
                        className="w-full [--outline-fill:var(--card)]"
                        asChild
                      >
                        <a href={`/api/auth/${provider}`}>
                          <ProviderIcon provider={provider} />
                          {continueWith(provider)}
                        </a>
                      </Button>
                    ))}
                  </div>
                )}
                {offered.dev_login !== null && (
                  <div className="space-y-stack">
                    {offered.providers.length > 0 && (
                      // the dev login answers a loopback request alone, so it
                      // is never the act the page asks for
                      <p className="text-center text-meta text-muted-foreground">or</p>
                    )}
                    <Button variant="outline" className="w-full" asChild>
                      <a href="/api/auth/dev">{devLoginAs(offered.dev_login)}</a>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Loaded>

          <p className="border-t pt-4 text-meta text-muted-foreground">
            {PRIVACY_NOTE}{' '}
            <Link to={PRIVACY} className="text-foreground underline underline-offset-4">
              {PRIVACY_LINK}
            </Link>
            {' · '}
            <Link to={TERMS} className="text-foreground underline underline-offset-4">
              {TERMS_LINK}
            </Link>
          </p>
          <InstallApp />
        </main>
      </div>
    </div>
  )
}
