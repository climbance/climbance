import { type BankChip } from '@climb/core'

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

// one filter's chips on a content browser page: `web-app/pages/author/`
export function Chips(props: {
  label: string
  chips: BankChip[]
  counted: boolean
  onPress: (value: string | number) => void
  // several chips on at once, each widening the filter, as the problem listing's
  multiple?: boolean
  // the label read by a screen reader alone, where the chips name themselves
  unlabelled?: boolean
}) {
  const group = { variant: 'outline', size: 'sm', className: 'w-auto flex-wrap', 'aria-label': props.label } as const
  const on = props.chips.filter((chip) => chip.on).map((chip) => String(chip.value))
  const items = props.chips.map((chip) => (
    <ToggleGroupItem key={chip.value} value={String(chip.value)} onClick={() => props.onPress(chip.value)}>
      {chip.label}
      {props.counted && (
        // the slot holds the widest count's digits, so a narrowed count moves no chip
        <span
          className="inline-block text-left text-muted-foreground tabular-nums group-data-[state=on]/toggle:text-current/80"
          style={chip.widest === undefined ? undefined : { minWidth: `${String(chip.widest).length}ch` }}
        >
          {chip.count}
        </span>
      )}
    </ToggleGroupItem>
  ))
  return (
    <div className="flex items-baseline gap-3">
      {!props.unlabelled && <span className="w-20 shrink-0 text-meta text-muted-foreground">{props.label}</span>}
      {props.multiple ? (
        <ToggleGroup type="multiple" {...group} value={on}>
          {items}
        </ToggleGroup>
      ) : (
        <ToggleGroup type="single" {...group} value={on[0] ?? ''}>
          {items}
        </ToggleGroup>
      )}
    </div>
  )
}
