import { FilterMenu } from 'climbance'

const statuses = [
  { value: 'live', label: 'live', count: 212, on: true },
  { value: 'retired', label: 'retired', count: 9, on: false },
]

const techniques = [
  { value: null, label: 'any', count: 212, on: false },
  { value: 'binary-search', label: 'binary-search', count: 18, on: true },
  { value: 'sliding-window', label: 'sliding-window', count: 14, on: false },
  { value: 'monotonic-stack', label: 'monotonic-stack', count: 0, on: false },
]

const difficulties = [
  { value: null, label: 'any', count: 212, on: true },
  { value: 'easy', label: 'easy', count: 64, on: false },
  { value: 'medium', label: 'medium', count: 101, on: false },
  { value: 'hard', label: 'hard', count: 47, on: false },
]

export const Default = () => (
  <FilterMenu label="difficulty" options={difficulties} counted onPick={() => {}} />
)

export const Picked = () => (
  <FilterMenu label="technique: binary-search" options={techniques} counted search onPick={() => {}} />
)

export const FilterRow = () => (
  <div className="flex flex-wrap items-center gap-2">
    <FilterMenu label="live" options={statuses} counted onPick={() => {}} />
    <FilterMenu label="technique: binary-search" options={techniques} counted search onPick={() => {}} />
    <FilterMenu label="target" options={techniques} counted search onPick={() => {}} />
    <FilterMenu label="difficulty" options={difficulties} counted onPick={() => {}} />
  </div>
)
