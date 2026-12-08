import { useState } from 'react'
import { useNavigate } from 'react-router'

import {
  examPool,
  FOUNDATIONS_LEVEL,
  newRecord,
  setting,
  sizeToSave,
  TEST_ABOUT,
  TEST_BACK,
  TEST_SIZE,
  TEST_START,
  testOpen,
  testSizeFrom,
  testSizes,
  testTitle,
  type Board,
  type Course,
  type SettingRecord,
} from '@climb/core'

import { Choice } from '@/components/Choice'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { linesOf, useKnowledge } from '@/knowledge/context'
import { examPath } from '@/knowledge/paths'
import type { TestStart } from '@/pages/ExamPage'

// a test's start, over the module page: the size, then the test's own page.
// The size chosen is the stored setting, so the dialog opens on it next time.
// `web-app/pages/knowledge/test/`
export function TestDialog({
  b,
  c,
  open,
  onOpenChange,
}: {
  b: Board
  c: Course
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const k = useKnowledge()
  const navigate = useNavigate()
  const pool = examPool(b, FOUNDATIONS_LEVEL).length
  const sizes = testSizes(pool)
  const stored = setting(linesOf<SettingRecord>(k.records, 'setting'), 'exam_size')
  const [size, setSize] = useState(() => testSizeFrom(sizes, stored))

  function start() {
    if (!size) return
    const save = sizeToSave(size, stored)
    if (save !== null) void k.add('setting', newRecord.setting('exam_size', save))
    void navigate(examPath(c.slug), { state: { size } satisfies TestStart })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{testTitle(c.title)}</DialogTitle>
          <DialogDescription>{TEST_ABOUT}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Choice label={TEST_SIZE}>
            <ToggleGroup
              type="single"
              variant="outline"
              value={size ? String(size) : ''}
              onValueChange={(value) => value && setSize(Number(value))}
            >
              {sizes.map((s) => (
                <ToggleGroupItem key={s.n} value={String(s.n)} className="tabular-nums">
                  {s.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Choice>
          <p className="text-meta text-muted-foreground">{testOpen(pool)}</p>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{TEST_BACK}</Button>
          </DialogClose>
          <Button disabled={!size} onClick={start}>
            {TEST_START}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
