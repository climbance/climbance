import { ChevronDown } from 'lucide-react'
import { useRef } from 'react'

import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

export function JumpMenu({ label, items }: { label: string; items: { id: string; label: string }[] }) {
  const destination = useRef<string | null>(null)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="compact">{label} <ChevronDown /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max max-w-[85vw]" onCloseAutoFocus={(event) => {
        const heading = destination.current && document.getElementById(destination.current)
        destination.current = null
        if (heading) {
          event.preventDefault()
          heading.focus({ preventScroll: true })
          heading.scrollIntoView({ block: 'start' })
        }
      }}>
        {items.map((item) => (
          <DropdownMenuItem key={item.id} onSelect={() => { destination.current = item.id }}>
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
