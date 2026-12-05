import type { ReactNode } from 'react'

import { SectionHeading } from '@/components/SectionHeading'

export function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <SectionHeading sub title={label} />
      {children}
    </div>
  )
}
