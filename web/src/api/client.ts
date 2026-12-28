import { engineClient, type components } from '@climb/core'
import { forgetSession } from '@/lib/offlineSession'
import { rememberLoginPath } from '@/lib/loginPath'

// the login page needs no session, so it is the one page a refusal leaves be
export const LOGIN = '/login'
// sends no request, so a person with no account reads it; Google's consent
// screen links here
export const PRIVACY = '/privacy'
// beside the privacy policy, and as open
export const TERMS = '/terms'

// relative: the page and the API share one origin, and the session is a cookie.
// A request with no session sends the browser to the login, by a full load
// rather than the router's: the login's own links leave the app for the provider
export const api = engineClient('', {
  signedOut() {
    forgetSession()
    if (window.location.pathname === LOGIN) return
    rememberLoginPath()
    window.location.replace(LOGIN)
  },
})

export type Board = components['schemas']['Board']
export type TechniqueRow = components['schemas']['TechniqueRow']
export type Card = components['schemas']['Card']
export type Carry = components['schemas']['Carry']
export type SubmissionRow = components['schemas']['SubmissionRow']
export type ListedCard = components['schemas']['ListedCard']
export type Studied = components['schemas']['Studied']
export type Timer = components['schemas']['Timer']
export type Rung = components['schemas']['Rung']
export type Recalled = components['schemas']['Recalled']
export type Named = components['schemas']['Named']
export type Gap = components['schemas']['Gap']
export type Template = components['schemas']['Template']
export type Submitted = components['schemas']['Submitted']
export type Sitting = components['schemas']['Sitting']
export type Attempt = components['schemas']['Attempt']
export type FailureMode = components['schemas']['FailureMode']
export type Failure = components['schemas']['Failure']
export type CaseResult = components['schemas']['CaseResult']
export type Hint = components['schemas']['Hint']
export type RecallAttempt = components['schemas']['RecallAttempt']
export type RecallPractice = components['schemas']['RecallPractice']
export type Prompted = components['schemas']['Prompted']
export type Candidate = components['schemas']['Candidate']
export type Listed = components['schemas']['Listed']
export type Picked = components['schemas']['Picked']
export type Provider = components['schemas']['Provider']
export type Me = components['schemas']['Me']
export type Feature = components['schemas']['Feature']
export type Lab = components['schemas']['Lab']
export type OpenedLab = components['schemas']['OpenedLab']
export type LabPlaces = components['schemas']['LabPlaces']
export type LabSystem = components['schemas']['System']
export type LabRequest = components['schemas']['RecordedRequest']
export type LabCheck = components['schemas']['RecordedCheck']
export type WorkerRevision = components['schemas']['LabWorkerRevision']
export type Trace = components['schemas']['RecordedTrace']
export type ModelCall = components['schemas']['RecordedCall']

export function candidates(technique: string, signal: AbortSignal) {
  return api.GET('/api/techniques/{technique}/candidates', {
    params: { path: { technique } },
    signal,
  })
}
export type GenerationFigures = components['schemas']['GenerationFigures']
export type ProductFigures = components['schemas']['ProductFigures']
export type SpendFigures = components['schemas']['SpendFigures']
export type AuthorArea = components['schemas']['AuthorArea']
export type InboxFigures = components['schemas']['InboxFigures']
