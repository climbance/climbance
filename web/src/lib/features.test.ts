import { APP_HOME } from '@climb/core'
import { expect, it } from 'vitest'

import { AI_ENGINEERING, homeOf } from '@/lib/features'

it('opens the app on AI Engineering only for a user the lab answers', () => {
  /** Another user would open on the not-found page. */
  expect(homeOf(['assistant', 'lab'])).toBe(AI_ENGINEERING)
  expect(homeOf(['assistant'])).toBe(APP_HOME)
})
