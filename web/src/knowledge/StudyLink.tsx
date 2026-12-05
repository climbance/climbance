import { STUDY, STUDY_MODULE, STUDY_TOPIC, type StartScope } from '@climb/core'
import { Play } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import { Button } from '@/components/ui/button'
import { studyPath } from '@/knowledge/filtered'

export function StudyLink({ scope, title, primary = !scope.topic && !scope.sub }: { scope: StartScope; title: string; primary?: boolean }) {
  const { pathname, search, hash } = useLocation()
  const label = scope.sub ? STUDY : scope.topic ? STUDY_TOPIC : STUDY_MODULE
  return (
    <Button asChild variant={primary ? 'default' : 'ghost'} size={primary ? 'default' : 'sm'}
      className={primary && (scope.topic || scope.sub) ? 'w-full' : 'min-h-11 shrink-0'}>
      <Link to={studyPath(scope)} state={{ studyOrigin: pathname + search + hash }}
        aria-label={scope.sub ? `Study ${title}` : `${label}, ${title}`}>
        <Play aria-hidden />{label}
      </Link>
    </Button>
  )
}
