import { ThemeToggle } from 'climbance'

export const Default = () => <ThemeToggle />

export const InTheNavigation = () => (
  <div className="flex max-w-form items-center justify-between border-b pb-2">
    <nav className="flex items-center gap-4 text-sm">
      <span className="font-medium">Practice</span>
      <span className="text-muted-foreground">Problems</span>
      <span className="text-muted-foreground">Cards</span>
      <span className="text-muted-foreground">Knowledge</span>
    </nav>
    <ThemeToggle />
  </div>
)
