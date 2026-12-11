# The login

The page at `/login`, under no section and open without a session.
`../../../api/sign-in.md` gives the sign-in flow.

- **The login page, the privacy policy and the terms of use carry no
  navigation.** The three pages open without a session, and every section
  behind the menu answers 401 to a request carrying none. The policy and the
  terms name the login as their way back, since the login is the page each
  is reached from.
- **The web login sends a browser holding a session to the board.** The
  page asks `/api/me` as it opens, and the form waits for the answer. The
  website's Sign in link points at `/login`, so a signed-in user who follows
  it would otherwise be asked to sign in again.
- **A page that requires sign-in keeps its path in the current tab.** The
  sign-in callback opens `/`. Before the router starts, the app consumes
  the saved path, including its query and fragment. Only local app pages
  qualify. A refused sign-in leaves the path available for another try.
- The web offers a provider only when its client is configured and says
  when there is no sign-in option. It separates the development login
  from provider buttons when both are available.
- **A refused sign-in returns to the login page as a code.** The callback is a
  navigation from the provider's site, so a refusal answers with the page that
  explains it. `?refused=` carries a code rather than a sentence, since a
  sentence names the address that was refused and a URL is kept in the
  browser's history.

## The web layout

- **The login fills the window, outside the frame's centred column.** From
  768px it is two equal columns at least the window's height: the brand
  side, which `../../brand.md` gives, and the form, centred both ways in the
  right half. Under 768px the brand side is a band, and the form starts
  32px below it.
- **The form reads, top to bottom: the title, the intro, a refusal, the
  provider buttons, the dev login, the privacy note and the browser's
  [install action](../shell/README.md#installing-climbance).** The title is
  `Sign in or sign up`, since a first sign-in creates the account. The
  intro, `Your first sign-in creates your account.`, says so in words. The
  intro shows only when a provider is configured.
- **Each provider is an outlined button of the same size, carrying the
  provider's own mark.** The page has no main act among the providers: a
  user signs in with the account they already hold, so a filled button
  would steer them to one provider. The buttons sit on the card colour, so
  they stand off the page. Each stays a plain link to
  `/api/auth/<provider>`, since the API answers it with a redirect.
- **The dev login follows the providers after `or`, outlined at the default
  size.** It answers a loopback request alone, so it is never the act the
  page asks for.
