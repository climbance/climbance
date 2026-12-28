# Browser tests

A few tests of the web app run in a real browser, against a real engine. The
other page tests run under Vitest in a simulated page, which has no layout:
every element there has the same position and no size.

## Which tests belong here

- **A test belongs here when its result depends on where things stand on the
  screen.** Examples are dragging a function on the lab's canvas and pressing
  a small dot. The simulated page cannot tell whether the pointer hits either.
- **Every other page test stays in the simulated page**, in a `.test.tsx` file
  beside its component. A test there starts no browser, so it runs faster.

## How a run works

`just browser-test` builds the pages and runs `web/tests/*.browser.ts` in
headless Chrome. It uses the Chrome installed on the machine and the Postgres
server `TEST_DATABASE_URL` names.

- **Each run has its own engine and database.** `tests/browser_engine.py`
  creates and migrates the database, serves the built pages on a free port, and
  drops the database when the run ends. Two checkouts can therefore run at
  once.
- **Each test starts a new lab.** The tests run in parallel as one user, and a
  shared lab would carry one test's changes into another.
- **An error the page throws fails the test**, even where every expectation
  held.
- **A failed test leaves a screenshot and a trace** in `web/test-results`. CI
  uploads them as the artifact `browser-tests`. `npx playwright show-trace`
  opens a trace.
- **CI runs the tests, and the pre-commit hook does not.** They need a page
  build and a database, which add seconds to each commit.

## The choice of tool

The tests use Playwright's test runner. Vitest's browser mode was the
alternative. The same three tests were written for each and timed on the
author's Mac in December 2026. Vitest ran against stubbed answers.

| | Playwright, real engine | Playwright, stubbed | Vitest, stubbed |
|---|---|---|---|
| Setup | 3.9 s | 0.8 s | none |
| 3 tests | 2.4 s | 2.7 s | 2.7 to 2.9 s |
| 30 tests | 14.6 s | 13.5 s | 8.5 s |

- **The real engine adds about three seconds a run and almost nothing per
  test.** A stub has to imitate the engine. In the comparison the stub answered
  a move with the old position, which failed the Vitest test and passed the
  Playwright one by timing.
- **Playwright's pointer actions are stable.** Vitest marks `userEvent.pointer`,
  which holds a press during a drag, as experimental in version 5.1.
