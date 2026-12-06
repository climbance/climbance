import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from 'climbance'

export const Destructive = () => (
  <AlertDialog open>
    <AlertDialogContent onOpenAutoFocus={(event) => event.preventDefault()}>
      <AlertDialogHeader>
        <AlertDialogTitle>Sign out and lose unsent records?</AlertDialogTitle>
        <AlertDialogDescription>
          3 records did not reach the engine. Signing out now deletes them from this browser.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Stay signed in</AlertDialogCancel>
        <AlertDialogAction variant="destructive">Sign out</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
)

export const Confirm = () => (
  <AlertDialog open>
    <AlertDialogContent onOpenAutoFocus={(event) => event.preventDefault()}>
      <AlertDialogHeader>
        <AlertDialogTitle>End the cold session?</AlertDialogTitle>
        <AlertDialogDescription>
          Nothing has passed yet, so the session counts as not solved. The rating keeps that game.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Keep solving</AlertDialogCancel>
        <AlertDialogAction>End</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
)

export const Small = () => (
  <AlertDialog open>
    <AlertDialogContent size="sm" onOpenAutoFocus={(event) => event.preventDefault()}>
      <AlertDialogHeader>
        <AlertDialogTitle>End the cold session?</AlertDialogTitle>
        <AlertDialogDescription>
          The session counts as solved, and the page then shows the problem.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Keep solving</AlertDialogCancel>
        <AlertDialogAction>End</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
)
