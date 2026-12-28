import type { LabCheck, LabRequest } from '@/api/client'

// how often the lab is read again while its stream is down
const RUNNING = 500
const IDLE = 5000

// follows a lab while the page is visible: `web-app/pages/lab/README.md`, A
// running request. The browser reopens a stream that drops. `read` stands in
// for it meanwhile, and answers whether a request or a check is running
export function watch(
  lab: string,
  tell: { latest: (read: LabRequest) => void; check: (read: LabCheck) => void },
  read: () => Promise<boolean>,
) {
  let stream: EventSource | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let left = false

  const again = (delay: number) => {
    clearTimeout(timer)
    timer = setTimeout(async () => {
      const running = await read()
      // the stream can be back, or closed with the page hidden
      if (left || !stream || stream.readyState === EventSource.OPEN) return
      // refused, where the browser tries no more
      if (stream.readyState === EventSource.CLOSED) open()
      again(running ? RUNNING : IDLE)
    }, delay)
  }
  const close = () => {
    clearTimeout(timer)
    stream?.close()
    stream = null
  }
  const open = () => {
    close()
    stream = new EventSource(`/api/labs/${lab}/changes`)
    stream.onopen = () => clearTimeout(timer)
    stream.onerror = () => again(RUNNING)
    stream.onmessage = ({ data }) => {
      clearTimeout(timer)
      const latest = JSON.parse(data) as LabRequest | null
      if (latest) tell.latest(latest)
    }
    // an event of its own: `api/lab-checks.md`, The routes
    stream.addEventListener('check', ({ data }) => tell.check(JSON.parse(data) as LabCheck))
  }
  const seen = () => (document.visibilityState === 'visible' ? open() : close())

  seen()
  document.addEventListener('visibilitychange', seen)
  return () => {
    left = true
    document.removeEventListener('visibilitychange', seen)
    close()
  }
}
