import { Button, ErrorLine } from 'climbance'

export const Refused = () => <ErrorLine>Refused: the run caps allow 20 submissions in 10 minutes.</ErrorLine>

export const FailedLoad = () => <ErrorLine>Could not load the board: 503 from the API.</ErrorLine>

export const WithFullErrorOnHover = () => (
  <ErrorLine title="TypeError: Failed to fetch (POST /api/knowledge/sync)">
    The last sync did not reach the engine. 3 answers wait to be sent.
  </ErrorLine>
)

export const BesideAPress = () => (
  <div className="space-y-2">
    <div className="flex items-center gap-2">
      <Button>Submit</Button>
      <Button variant="outline">Run samples</Button>
    </div>
    <ErrorLine>Refused: this sitting ended when the time limit ran out.</ErrorLine>
  </div>
)
