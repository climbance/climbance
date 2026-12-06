import {
  Button,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from 'climbance'

export const AccountMenu = () => (
  <div className="flex justify-end">
    <DropdownMenu open modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm">Your account</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="space-y-0.5 px-2 py-1.5">
          <p className="font-medium">learner@example.com</p>
          <p className="text-meta break-all font-mono text-muted-foreground">u-4f9c2a</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem>Settings</DropdownMenuItem>
        <DropdownMenuItem>Author pages</DropdownMenuItem>
        <DropdownMenuItem>Signed-in devices</DropdownMenuItem>
        <DropdownMenuItem variant="destructive">Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>
)

export const CheckAndRadio = () => (
  <DropdownMenu open modal={false}>
    <DropdownMenuTrigger asChild>
      <Button variant="outline" size="sm">Queue options</Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent className="w-56">
      <DropdownMenuLabel>Levels</DropdownMenuLabel>
      <DropdownMenuCheckboxItem checked>0 Foundation</DropdownMenuCheckboxItem>
      <DropdownMenuCheckboxItem checked>1 Associate</DropdownMenuCheckboxItem>
      <DropdownMenuCheckboxItem>2 Professional</DropdownMenuCheckboxItem>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Order</DropdownMenuLabel>
      <DropdownMenuRadioGroup value="due">
        <DropdownMenuRadioItem value="due">Most overdue first</DropdownMenuRadioItem>
        <DropdownMenuRadioItem value="new">New questions first</DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled>
        Review now
        <DropdownMenuShortcut>R</DropdownMenuShortcut>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
)
