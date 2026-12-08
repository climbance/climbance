# design-sync notes

The design system is the web app's own components (`web/src/components/ui/` and
the shared shapes in `web/src/components/`), synced to the Design System
artifact named in `artifact.json`. `web/` is an app, not a package, so the sync
builds a package of its own first.

## The build

- `node .design-sync/build.mjs` (`buildCmd`) writes `.design-sync/.cache/pkg/`:
  - `dist/index.js` and `dist/style.css`, from `.design-sync/src/index.ts`, by
    the repo's own Vite with `@vitejs/plugin-react` and `@tailwindcss/vite`,
    rooted at `web/`. React and react-dom stay external.
  - `dist/fonts/`: Vite's lib mode inlines every font as base64; the script
    writes each out to a file and points the CSS at it.
  - `types/`: `tsc -p .design-sync/tsconfig.dts.json`. tsc keeps the `@/`
    alias in the emitted `.d.ts`; the script rewrites it to relative paths,
    or the converter sees one component.
  - `.cache/react/node_modules/`: copies of react (root), react-dom (`web/`'s)
    and scheduler. The root holds react 19.3.0 beside react-dom 19.3.1, and
    React 19 throws on the pair ("ReactDOM.createRoot is not a function" in
    every preview). The folder must be named `node_modules`: esbuild walks up
    through `node_modules` folders, and a plain folder let it reach the root's
    mismatched copy. Pass this folder as `--node-modules`.
  - `.cache/react/node_modules/climbance-theme/theme.css`, the token source
    (`tokensPkg`, `tokensGlob`). The script reads `web/src/index.css`'s
    `:root` block and splits each `light-dark()` into a light value on
    `:root` and a dark one under `:root[data-theme='dark']`: the token pages
    take only plain colours, and the theme's `color-scheme` follows
    `data-theme`, so the two forms resolve alike. It then deletes those
    declarations from the compiled `:root`, or the bundle's later copy wins
    and the pages show no colour. It adds one Geist and one Geist Mono face
    without `unicode-range`, since the pages list no face that has one.
  - Type roles: the token pages list only font-size tokens, as sizes. The
    script adds `--font-size-<role>` to the theme sheet for the eight roles
    in `web/src/index.css`, so the "Font sizes" group shows the roles. The
    converter writes a style's size alone: every style takes the first family
    (sans), and `tokens.css` gives each 400, 1.4 and no tracking. So the
    script also lists `--line-height-<role>`, `--font-weight-<role>` and
    `--letter-spacing-<role>` where the role sets one, code-inline's weight
    read off `.code-inline`. The token format takes a per-style line height,
    weight and family, but the converter has no setting for them, so the
    Typography page's styles still read 400 and 1.4.
  - Tailwind's own `--text-*`, `--color-*` and `--default-*` move from the
    compiled `:root, :host` theme block to `:root:root`, which the token
    reader skips (it unwraps `:where()`) and the browser still applies. The
    pages then show neither Tailwind's sizes nor the `color-*` aliases, nor a
    font family called `family` read off `--default-font-family`.
    `[THEME_SKIPPED]` for `:root:root` is expected.
  - Comments on variables cannot become usage notes: `tokens.json` has no
    such field, and `config.json` refuses keys the converter does not know.
- `guidelinesGlob` publishes `design-system.md`, `diagrams.md` and `brand.md`
  from `docs/architecture/web-app/` as the artifact's guidelines, so the
  design agent reads the rules the repo holds. The path is relative to
  `.design-sync/.cache/pkg`, as `docsMap`'s are.
- `.design-sync/src/index.ts` is the export list. A component added to the
  design system is a line there.
- `.design-sync/src/styles.css` imports `web/src/index.css` and adds
  `@source inline(...)` lists, so token utilities a design reaches for
  (`bg-primary-container`, `text-meta`, `gap-stack`, …) are compiled even
  where the app does not use them yet.
- Render checks run in Playwright's cached headless shell:
  `DS_CHROMIUM_PATH=$(ls -d ~/Library/Caches/ms-playwright/chromium_headless_shell-1223/*/chrome-headless-shell)`,
  with `playwright` installed in `.ds-sync/`. No playwright release on this
  machine pins build 1223, so the variable is required.

## Components

- Flat shadcn exports (`DialogContent`, `TableRow`, …) do not fold into their
  parent: the converter folds only namespace compounds. They are excluded as
  cards with `componentSrcMap: null` and stay on `window.Climbance`; each
  parent's preview composes them. `MemoryRouter` is excluded the same way.
- Groups come from the stub docs in `.design-sync/docs/<group>.md` (frontmatter
  `category` only), mapped per component in `docsMap`.
- `provider` is `MemoryRouter`: PageHeader, PickRow and BackLink render
  react-router links.
- Left out of the export list on purpose: data-bound views that read the API
  or the knowledge store (PageFrame, TemplatePanel, GraphView, ProblemFacts,
  SittingView, AccountMenu, CodeEditor and the rest of `web/src/components/`).
- `lucide-react` is not on the global. The app's icons reach a design only
  inside the components that render them.

## Previews

- The card page's body is white (`#fff`, fixed in the converter's emitter),
  the same as `--card` in light. Panel, PickRow and PageSection wrap each cell
  in `rounded-lg bg-background p-4`, the page ground a panel sits on in the
  app; without it a panel shows no edge.
- `src/styles.css` sources `.design-sync/previews`, so a class a preview uses
  is compiled. Before that, `h-64`, `w-96` and `max-w-md` set nothing.
- Overlays render open (`open`, `modal={false}` for DropdownMenu) on single
  cards with a fixed viewport (`overrides`). AlertDialog's preview passes
  `onOpenAutoFocus={(e) => e.preventDefault()}` and RowDialog's blurs the
  active element after mount, or the capture shows a focus ring.
- FilterMenu and JumpMenu own their dropdown root and take no `open` prop:
  their cards show the closed trigger. DropdownMenu's card shows the open list.
- ThemeToggle reads the scheme stored in the browser; its card shows light only.
- Choice has no caller in `web/src` now; its card composes it with ToggleGroup
  and RadioGroup as the old exam and filtered-queue pages did.
- The converter writes a prop's type by its name and never defines it, so a
  prop typed by `@climb/core` read as an undefined name. `dtsPropsFor` in
  `config.json` spells out those props for Chips, FilterMenu, DataGrid,
  CardItems, StepStrip and StepMark. It copies the core interfaces, so a
  change to one of them is made there too.
- Badge, Table and Toggle are not exported: no page uses Badge, and Table
  and Toggle are parts of DataGrid, FigureTable and ToggleGroup.
- Prop types typed from `@climb/core` or the API schema (DataGrid, Verdict,
  CaseStrip, RowDialog) are filled with plain object literals of that shape.

## Pages

The artifact's Assets view holds two groups of page screenshots,
`<name>-<theme>.png`, each beside a `README.md` naming each route, what its
fixture shows, and the mode it was captured in. `pages.json` lists the groups,
the width and the themes. It is a file of its own because the driver refuses
any key `config.json` does not know.

- **Pages** holds what a learner sees. The capture builds the web app for
  production and serves it with `vite preview`.
- **Author** holds the author's pages, which a learner never sees.
- `node .design-sync/pages/capture.mjs` answers every `/api/` request from
  `pages/fixtures.mjs`, refuses every request off the app's origin, and writes
  each group to its `out` folder under `.design-sync/.cache/`. A request with
  no fixture fails the run and is named. Set `DS_CHROMIUM_PATH` as for the
  driver.
- The fixtures are invented: problems, questions and a lesson written for the
  pictures. The content repository is private, so no recorded response goes
  here.
- The clock is fixed at `NOW` in `fixtures.mjs`, so a relative date reads the
  same at every sync. A question's choices are still shuffled per load.
- The layout puts nothing under `assets/`, and a publish leaves alone the
  files the build did not make, so the groups are published apart from the
  plan. After the plan's check reads CLEAN, run the capture, then
  `node .design-sync/pages/calls.mjs`. It prints one `publish_files` call in
  patch mode: every picture as `project/assets/<group>/<file>`, and in
  `remove` each old picture the capture no longer makes. A group taken out of
  `pages.json` is removed whole by the next sync's call, README included.
  Send the call over the version the sync just published.
- `calls.mjs` reads the removals from `.cache/artifact/listing.json`, and the
  CLEAN check deletes that file. List the artifact again after the check and
  save the listing there before running `calls.mjs`, or the call removes
  nothing.
- A page in `pages.json` may name `press`, the accessible names pressed in
  order, each a button or a tab, and `width`, a phone's 390px. A phone's
  sitting needs the Code tab pressed before Submit, since a hidden pane's
  buttons cannot be pressed.
- A page may also name `stall`, an API path the capture never answers, and
  `until`, a selector awaited after the last press. The running pictures
  stall the test run so Run is captured mid-run.
- A page may name `hover`, a link's accessible name the mouse rests on when
  the picture is taken, or `tap`, one a touch taps first. A tapped page runs
  with touch, as a phone does, and its picture stops at the viewport: a full
  page would leave the bar fixed to the screen's foot in the page's middle.
  The Graph view's pointed pictures use them.
- A page wider than 1280px shows so in its picture: the author grid's last
  column runs past the window.

## Re-sync risks

- `build.mjs` copies React from `node_modules` and `web/node_modules`. When the
  repo aligns react and react-dom, the copy step still works; when either moves
  version, rebuild.
- Prop types for Verdict, DataGrid and Chips come from the generated API schema
  and `@climb/core`. A schema change moves their `.d.ts` and may stale a
  preview's sample data.
- `build.mjs` throws when a `:root` token is missing from the compiled block,
  a type role from `web/src/index.css`, the compiled `:root, :host` theme
  block, or the Geist latin file from the bundle's fonts: a Tailwind or
  fontsource upgrade that renames one stops the build rather than drop tokens.
- The driver does not run `buildCmd`: run `node .design-sync/build.mjs` before
  it whenever `web/` or `build.mjs` changed.
- The safelist in `src/styles.css` names token roles by hand. A token added to
  `web/src/index.css` reaches designs only once added there too.
- Disclosure's stories are wider than a grid cell, and the driver warned
  `GRID_OVERFLOW` on them. Its card is in column mode
  (`overrides.Disclosure.cardMode`), which gives each story the card's width.
- A comment above a story in a preview file is printed under the story
  before it in the component's README. Put a preview's comments at the top of
  the file.
- A preview of `PickRow`, or of a part holding one, passes `stats`: the prop
  is required, and without it the card renders an empty root.
