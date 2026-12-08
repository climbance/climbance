import { ResizableHandle, ResizablePanel, ResizablePanelGroup, PythonCode } from 'climbance'

const pane = 'flex h-full flex-col gap-1 p-3'

export const Horizontal = () => (
  <div className="h-72 rounded-lg border">
    <ResizablePanelGroup>
      <ResizablePanel defaultSize="40" minSize="20">
        <div className={pane}>
          <span className="text-meta text-muted-foreground">Statement</span>
          <p className="text-body">
            Return the smallest eating speed at which every pile is finished within h hours.
          </p>
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize="60" minSize="20">
        <div className={pane}>
          <span className="text-meta text-muted-foreground">Code</span>
          <PythonCode code={'def solve(piles, h):\n    lo, hi = 1, max(piles)\n    while lo < hi:\n        mid = (lo + hi) // 2\n        ...'} />
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  </div>
)

export const Vertical = () => (
  <div className="h-72 rounded-lg border">
    <ResizablePanelGroup orientation="vertical">
      <ResizablePanel defaultSize="65" minSize="20">
        <div className={pane}>
          <span className="text-meta text-muted-foreground">Code</span>
          <PythonCode code={'from bisect import bisect_left\n\ndef solve(nums, target):\n    return bisect_left(nums, target)'} />
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize="35" minSize="10">
        <div className={pane}>
          <span className="text-meta text-muted-foreground">Results</span>
          <p className="text-body">3 of 3 sample cases passed.</p>
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  </div>
)

export const WithHandle = () => (
  <div className="h-72 rounded-lg border">
    <ResizablePanelGroup>
      <ResizablePanel defaultSize="50" minSize="20">
        <div className={pane}>
          <span className="text-meta text-muted-foreground">Your recall</span>
          <PythonCode code={'lo, hi = 0, len(nums)\nwhile lo < hi:\n    mid = (lo + hi) // 2\n    if nums[mid] < target:\n        lo = mid + 1\n    else:\n        hi = mid'} />
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize="50" minSize="20">
        <div className={pane}>
          <span className="text-meta text-muted-foreground">The template's form</span>
          <PythonCode code={'lo, hi = 0, len(nums)\nwhile lo < hi:\n    mid = (lo + hi) // 2\n    if nums[mid] < target:\n        lo = mid + 1\n    else:\n        hi = mid\nreturn lo'} />
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  </div>
)
