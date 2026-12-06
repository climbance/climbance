import { Badge } from 'climbance'

export const Variants = () => (
  <div className="flex flex-wrap items-center gap-2">
    <Badge>new</Badge>
    <Badge variant="secondary">optional</Badge>
    <Badge variant="outline">core</Badge>
    <Badge variant="destructive">retired</Badge>
    <Badge variant="ghost">mapped</Badge>
    <Badge variant="link">binary-search</Badge>
  </div>
)

export const BesideATitle = () => (
  <div className="space-y-2">
    <div className="flex items-center gap-2">
      <span className="font-medium">Python · Functions</span>
      <Badge variant="secondary">optional</Badge>
    </div>
    <div className="flex items-center gap-2">
      <span className="font-medium">Smallest feasible speed</span>
      <Badge variant="outline">2 attempts</Badge>
    </div>
    <div className="flex items-center gap-2">
      <span className="font-medium">Count the islands</span>
      <Badge variant="destructive">defective</Badge>
    </div>
  </div>
)
