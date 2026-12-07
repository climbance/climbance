---
paths:
  - "web/**"
  - "native/**"
---

Read `docs/architecture/web-app/README.md` before changing a page or a screen,
and the file it names for the page: `web-app/pages/` holds one folder per page,
`web-app/areas.md` a page's areas and `web-app/design-system.md` the design
system. `docs/architecture/core-package/screens.md` lists every screen of both
clients. They win over the code on any difference.

`native/` is frozen: `docs/architecture/native-app/README.md` gives the freeze.
Do not mirror a web or `packages/core` change there, and do not report a
difference between the web and the phone as drift.
