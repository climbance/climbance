# The login

The page at `/login` and the phone's Login screen, under no section and open
without a session. `../../../api/sign-in.md` gives the sign-in flow.

- **The login page, the privacy policy, the terms of use and the deletion
  page carry no navigation.** The four pages open without a session, and
  every section behind the menu answers 401 to a request carrying none. The
  policy, the terms and the deletion page name the login as their way back,
  since the login is the page each is reached from.
- The web offers a provider only when its client is configured and says
  when there is no sign-in option. It separates the development login
  from provider buttons when both are available.
- **A refused sign-in returns to the login page as a code.** The callback is a
  navigation from the provider's site, so a refusal answers with the page that
  explains it. `?refused=` carries a code rather than a sentence, since a
  sentence names the address that was refused and a URL is kept in the
  browser's history.
