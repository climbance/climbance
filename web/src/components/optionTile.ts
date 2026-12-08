import { cn } from '@/lib/utils'

// one option tile, as a choice is drawn wherever one is offered or read back:
// picked reads bordered and tinted, and an open choice tints on hover. A
// button, a label and a list item each carry it, so it is a class. A picked
// tile reads in the primary container, as a selection. Once answered, a
// marked tile's border reads in its verdict's colour
export const optionTile = (picked: boolean, open = true, mark?: 'passed' | 'wrong') =>
  cn(
    'flex gap-3 rounded-lg border px-4 py-2.5 text-left',
    picked ? 'border-primary bg-primary-container' : open && 'state-layer',
    mark === 'passed' && 'border-verdict-passed',
    mark === 'wrong' && 'border-verdict-wrong',
  )

// the mark's word beside the tile, in the same colour
export const optionMarkText = (mark: 'passed' | 'wrong') =>
  cn('text-meta font-medium', mark === 'passed' ? 'text-verdict-passed' : 'text-verdict-wrong')
