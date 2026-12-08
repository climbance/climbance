import { Chips } from 'climbance'

export const Counted = () => (
  <Chips
    label="Level"
    counted
    onPress={() => {}}
    chips={[
      { value: 0, label: '0 Foundation', count: 84, widest: 84, on: false },
      { value: 1, label: '1 Associate', count: 112, widest: 112, on: true },
      { value: 2, label: '2 Professional', count: 57, widest: 57, on: false },
      { value: 3, label: '3 Expert', count: 0, widest: 9, on: false },
    ]}
  />
)

// another filter narrowed the counts: each slot keeps its unfiltered width, so no chip moves
export const Narrowed = () => (
  <Chips
    label="Level"
    counted
    onPress={() => {}}
    chips={[
      { value: 0, label: '0 Foundation', count: 8, widest: 84, on: false },
      { value: 1, label: '1 Associate', count: 12, widest: 112, on: true },
      { value: 2, label: '2 Professional', count: 5, widest: 57, on: false },
      { value: 3, label: '3 Expert', count: 0, widest: 9, on: false },
    ]}
  />
)

export const Uncounted = () => (
  <Chips
    label="Module"
    counted={false}
    onPress={() => {}}
    chips={[
      { value: 'py', label: 'py', count: 253, on: true },
      { value: 'sys-design', label: 'sys-design', count: 140, on: false },
      { value: 'ai-eng', label: 'ai-eng', count: 96, on: false },
      { value: 'algo', label: 'algo', count: 71, on: false },
    ]}
  />
)

export const FilterSet = () => (
  <div className="space-y-2">
    <Chips
      label="Module"
      counted={false}
      onPress={() => {}}
      chips={[
        { value: 'py', label: 'py', count: 253, on: true },
        { value: 'sys-design', label: 'sys-design', count: 140, on: false },
        { value: 'ai-eng', label: 'ai-eng', count: 96, on: false },
      ]}
    />
    <Chips
      label="Topic"
      counted
      onPress={() => {}}
      chips={[
        { value: 'core', label: 'Core language', count: 168, widest: 168, on: true },
        { value: 'stdlib', label: 'Everyday library', count: 85, widest: 85, on: false },
      ]}
    />
    <Chips
      label="Kind"
      counted
      onPress={() => {}}
      chips={[
        { value: 'principle', label: 'principle', count: 61, widest: 61, on: false },
        { value: 'output', label: 'output', count: 49, widest: 49, on: false },
        { value: 'pattern', label: 'pattern', count: 33, widest: 33, on: false },
        { value: 'debug', label: 'debug', count: 25, widest: 25, on: false },
      ]}
    />
  </div>
)
