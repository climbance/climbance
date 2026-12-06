import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow, Tag } from 'climbance'

const PROBLEMS = [
  { title: 'Koko eating bananas', technique: 'binary-search', status: 'Solved', difficulty: 'medium' },
  { title: 'First bad build', technique: 'binary-search', status: 'Attempted', difficulty: 'easy' },
  { title: 'Split the array into k parts', technique: 'binary-search, greedy', status: '', difficulty: 'hard' },
  { title: 'Ship parcels within d days', technique: 'binary-search', status: '', difficulty: 'medium' },
]

export const ProblemListing = () => (
  <div className="overflow-hidden rounded-lg bg-card">
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="h-11 px-5">Problem</TableHead>
          <TableHead className="h-11 px-5">Techniques</TableHead>
          <TableHead className="h-11 px-5">Status</TableHead>
          <TableHead className="h-11 px-5">Difficulty</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {PROBLEMS.map((one) => (
          <TableRow key={one.title} className="hover:bg-muted/60">
            <TableCell className="px-5 py-3 text-body font-semibold whitespace-normal">{one.title}</TableCell>
            <TableCell className="px-5 py-3 text-meta text-muted-foreground">{one.technique}</TableCell>
            <TableCell className="px-5 py-3 text-meta text-muted-foreground">{one.status}</TableCell>
            <TableCell className="px-5 py-3">
              <Tag>{one.difficulty}</Tag>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
)

export const WithCaptionAndFooter = () => (
  <Table>
    <TableCaption>Sittings on binary-search this week.</TableCaption>
    <TableHeader>
      <TableRow>
        <TableHead>Day</TableHead>
        <TableHead>Problem</TableHead>
        <TableHead className="text-right">Time</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      <TableRow>
        <TableCell>Mon 30 Nov</TableCell>
        <TableCell>Koko eating bananas</TableCell>
        <TableCell className="text-right tabular-nums">12:04</TableCell>
      </TableRow>
      <TableRow>
        <TableCell>Wed 2 Dec</TableCell>
        <TableCell>First bad build</TableCell>
        <TableCell className="text-right tabular-nums">6:41</TableCell>
      </TableRow>
      <TableRow data-state="selected">
        <TableCell>Fri 4 Dec</TableCell>
        <TableCell>Ship parcels within d days</TableCell>
        <TableCell className="text-right tabular-nums">21:17</TableCell>
      </TableRow>
    </TableBody>
    <TableFooter>
      <TableRow>
        <TableCell colSpan={2}>Total</TableCell>
        <TableCell className="text-right tabular-nums">40:02</TableCell>
      </TableRow>
    </TableFooter>
  </Table>
)
