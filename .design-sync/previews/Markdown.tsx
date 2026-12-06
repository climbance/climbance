import { Markdown } from 'climbance'

export const Statement = () => (
  <Markdown>
    {[
      'Koko has `n` piles of bananas. Return the **smallest** speed `k` such that every pile is eaten within `h` hours.',
      '',
      '- Each hour she eats `k` bananas from one pile.',
      '- A pile with fewer than `k` left is finished, and the hour ends.',
      '',
      '```python',
      'def solve(piles: list[int], h: int) -> int:',
      '    lo, hi = 1, max(piles)',
      '    while lo < hi:',
      '        mid = (lo + hi) // 2',
      '        if sum((p + mid - 1) // mid for p in piles) <= h:',
      '            hi = mid',
      '        else:',
      '            lo = mid + 1',
      '    return lo',
      '```',
    ].join('\n')}
  </Markdown>
)

export const Table = () => (
  <Markdown>
    {[
      '| method | 0 rows | 2+ rows |',
      '|---|---|---|',
      '| `scalar_one()` | `NoResultFound` | `MultipleResultsFound` |',
      '| `scalar_one_or_none()` | `None` | `MultipleResultsFound` |',
      '| `first()` | `None` | first row, rest dropped |',
    ].join('\n')}
  </Markdown>
)

export const Lesson = () => (
  <Markdown>
    {[
      '## Why the interval is half-open',
      '',
      'With `hi = len(xs)` the answer can be one past the last index, which is exactly where a target larger than every value belongs. See the [Python docs](https://docs.python.org/3/library/bisect.html).',
      '',
      '> A closed interval needs a second check after the loop.',
    ].join('\n')}
  </Markdown>
)
