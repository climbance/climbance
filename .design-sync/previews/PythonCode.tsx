import { PythonCode } from 'climbance'

export const Template = () => (
  <PythonCode
    code={[
      'def solve(xs: list[int], target: int) -> int:',
      '    lo, hi = 0, len(xs)',
      '    while lo < hi:',
      '        mid = (lo + hi) // 2',
      '        if xs[mid] < target:',
      '            lo = mid + 1',
      '        else:',
      '            hi = mid',
      '    return lo',
    ].join('\n')}
  />
)

export const Signature = () => <PythonCode code="def solve(piles: list[int], h: int) -> int:" />

export const WrapsAtNarrowWidth = () => (
  <div className="max-w-xs">
    <PythonCode
      code={[
        'def solve(edges: list[tuple[int, int, int]], source: int, target: int) -> int:',
        '    # a node popped twice is skipped: the heap keeps its stale entries',
        '    dist = {source: 0}',
        "    heap = [(0, source)]",
        '    return dist.get(target, -1)',
      ].join('\n')}
    />
  </div>
)
