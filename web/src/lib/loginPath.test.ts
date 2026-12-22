// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest'

import { rememberLoginPath, restoreLoginPath } from './loginPath'

afterEach(() => {
  sessionStorage.clear()
  history.replaceState(null, '', '/')
})

it('restores a deep link once, across login and a refused attempt', () => {
  const path = '/algorithms/problems/abc?from=problems&list=q%3Dcart#example'
  history.replaceState(null, '', path)
  rememberLoginPath()
  history.replaceState(null, '', '/login?refused=incomplete')
  restoreLoginPath()
  expect(location.pathname).toBe('/login')
  history.replaceState(null, '', '/')
  restoreLoginPath()
  expect(location.pathname + location.search + location.hash).toBe(path)
  history.replaceState(null, '', '/')
  restoreLoginPath()
  expect(location.pathname).toBe('/')
})

it('restores the lab after a login', () => {
  sessionStorage.setItem('climb.login-path', '/ai-engineering/lab')
  restoreLoginPath()
  expect(location.pathname).toBe('/ai-engineering/lab')
})

it.each(['//example.org/algorithms', '/api/auth/dev', '/login'])(
  'ignores an invalid saved destination %s',
  (path) => {
    sessionStorage.setItem('climb.login-path', path)
    restoreLoginPath()
    expect(location.pathname).toBe('/')
    expect(sessionStorage.getItem('climb.login-path')).toBeNull()
  },
)
