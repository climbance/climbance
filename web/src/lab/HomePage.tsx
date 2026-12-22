import { LAB_LINE, OF, OPEN_LAB, SECTION_AI_ENGINEERING } from '@climb/core'
import { Link } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { LAB_PATH } from '@/lib/navSections'
import { NotFoundPage } from '@/pages/NotFoundPage'

// the AI Engineering section's home: `web-app/pages/lab/README.md`
export function HomePage() {
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')
  if (me.data && !me.data.features.includes('lab')) return <NotFoundPage />

  return (
    <section className="space-y-section">
      <PageHeader title={SECTION_AI_ENGINEERING} note={LAB_LINE} />
      <Loaded of={OF.lab} state={me}>
        {() => (
          <Button asChild>
            <Link to={LAB_PATH}>{OPEN_LAB}</Link>
          </Button>
        )}
      </Loaded>
    </section>
  )
}
