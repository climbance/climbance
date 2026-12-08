import { ToggleGroup, ToggleGroupItem } from 'climbance'

export const Confidence = () => (
  <div className="max-w-form space-y-2">
    <p className="font-medium">How sure are you?</p>
    <ToggleGroup type="single" variant="outline" size="sm" className="w-auto flex-wrap" defaultValue="leaning">
      <ToggleGroupItem value="guess">guess</ToggleGroupItem>
      <ToggleGroupItem value="leaning">leaning</ToggleGroupItem>
      <ToggleGroupItem value="sure">sure</ToggleGroupItem>
    </ToggleGroup>
    <p className="text-meta text-muted-foreground">
      A guess is a fine answer. The level is kept with the claim, so a guess is never read as sure.
    </p>
  </div>
)

export const FilterChips = () => (
  <div className="flex items-baseline gap-3">
    <span className="w-20 shrink-0 text-meta text-muted-foreground">Level</span>
    <ToggleGroup type="single" variant="outline" size="sm" className="w-auto flex-wrap" defaultValue="1">
      {[
        ['all', 'all', 184],
        ['0', 'Foundation', 62],
        ['1', 'Associate', 71],
        ['2', 'Professional', 39],
        ['3', 'Expert', 12],
      ].map(([value, label, count]) => (
        <ToggleGroupItem key={value} value={String(value)}>
          {label}
          <span
            className="inline-block text-left text-muted-foreground tabular-nums group-data-[state=on]/toggle:text-current/80"
            style={{ minWidth: '3ch' }}
          >
            {count}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  </div>
)

export const Joined = () => (
  <ToggleGroup type="single" variant="outline" spacing={0} defaultValue="easy">
    <ToggleGroupItem value="easy">easy</ToggleGroupItem>
    <ToggleGroupItem value="medium">medium</ToggleGroupItem>
    <ToggleGroupItem value="hard">hard</ToggleGroupItem>
  </ToggleGroup>
)

export const Multiple = () => (
  <ToggleGroup type="multiple" defaultValue={['solved', 'unsolved']}>
    <ToggleGroupItem value="solved">solved</ToggleGroupItem>
    <ToggleGroupItem value="unsolved">unsolved</ToggleGroupItem>
    <ToggleGroupItem value="unseen">unseen</ToggleGroupItem>
    <ToggleGroupItem value="retired" disabled>retired</ToggleGroupItem>
  </ToggleGroup>
)
