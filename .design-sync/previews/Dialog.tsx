import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'climbance'

export const Open = () => (
  <Dialog open>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Retire this problem?</DialogTitle>
        <DialogDescription>
          The author reads each request and retires the problem by hand. Say what is wrong with it.
        </DialogDescription>
      </DialogHeader>
      <p className="text-body">
        The statement asks for the smallest speed, but its cases also accept the largest.
      </p>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">Keep the problem</Button>
        </DialogClose>
        <Button>Send the request</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)
