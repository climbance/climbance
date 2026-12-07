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
        <AlertDialogTitle>Reset the editor?</AlertDialogTitle>
        <AlertDialogDescription>
          The starter replaces the code you typed. Your submissions stay as they are.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Keep my code</AlertDialogCancel>
        <AlertDialogAction>Reset</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
)

export const Small = () => (
  <AlertDialog open>
    <AlertDialogContent size="sm" onOpenAutoFocus={(event) => event.preventDefault()}>
      <AlertDialogHeader>
        <AlertDialogTitle>Reset to the samples?</AlertDialogTitle>
        <AlertDialogDescription>
          Your own cases are removed, and the three samples return.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Keep my cases</AlertDialogCancel>
        <AlertDialogAction>Reset</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
)
