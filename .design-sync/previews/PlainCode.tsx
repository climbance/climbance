import { PlainCode } from 'climbance'

export const FailingArgs = () => <PlainCode wrap>{'[[1, 4, 1, 1], 8]\n→ 3'}</PlainCode>

export const Traceback = () => (
  <PlainCode wrap>
    {[
      'Traceback (most recent call last):',
      '  File "solution.py", line 7, in solve',
      '    for start, end in intervals[k]:',
      "TypeError: 'int' object is not iterable",
    ].join('\n')}
  </PlainCode>
)

export const LongValueWraps = () => (
  <div className="max-w-xs">
    <PlainCode wrap>
      {JSON.stringify([[3, 6, 7, 11, 14, 18, 21, 25, 30, 32, 37, 41, 45, 52, 58, 63, 70, 74, 81, 88, 93, 97], 12])}
    </PlainCode>
  </div>
)

export const Unwrapped = () => <PlainCode>{'climb problem --retire 3f9a1c2e --reason defective'}</PlainCode>
