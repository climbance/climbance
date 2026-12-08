import { ThemeToggle } from 'climbance'

export const Default = () => <ThemeToggle />

export const InTheNavigation = () => (
  <div className="flex max-w-form items-center justify-between border-b pb-2">
    <nav className="flex items-center gap-4 text-meta">
      <span className="font-medium">Algorithms</span>
      <span className="text-muted-foreground">Fundamentals</span>
    </nav>
    <ThemeToggle />
  </div>
)
