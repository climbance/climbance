import { Tag } from 'climbance'

export const Labels = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Tag>easy</Tag>
    <Tag>medium</Tag>
    <Tag>hard</Tag>
    <Tag>procedure</Tag>
    <Tag>optional</Tag>
    <Tag>gap</Tag>
  </div>
)

export const Tones = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Tag>paused</Tag>
    <Tag tone="warning">gap</Tag>
    <Tag tone="destructive">retired</Tag>
  </div>
)

const Band = ({ label }: { label: string }) => (
  <Tag>
    <svg aria-hidden viewBox="0 0 16 16" className="size-3.5">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {label === 'medium' && <path d="M8 1.75 A6.25 6.25 0 0 0 8 14.25 Z" fill="currentColor" />}
      {label === 'hard' && <circle cx="8" cy="8" r="6.25" fill="currentColor" />}
    </svg>
    {label}
  </Tag>
)

export const Difficulty = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Band label="easy" />
    <Band label="medium" />
    <Band label="hard" />
  </div>
)

export const BesideATitle = () => (
  <div className="space-y-2">
    <div className="flex items-center gap-2">
      <span className="font-medium">Smallest feasible speed</span>
      <Tag>medium</Tag>
    </div>
    <div className="flex items-center gap-2">
      <span className="font-medium">Lower bound on a sorted list</span>
      <Tag>optional</Tag>
    </div>
  </div>
)
