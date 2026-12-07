# Brand

The logo, the brand colour and the few places the brand appears. Everything
else reads in the neutral roles and Ink, as `design-system.md` gives.

## The brand colour

- **Three tokens carry the brand's blue-teal: `brand`, `brand-deep` and
  `brand-wash`.** `brand` is the logo's symbol, `brand-deep` text on the
  brand's ground, and `brand-wash` that ground. Each holds a light and a
  dark value in one declaration, as the other colour tokens do.
- **The brand colour never marks an outcome, an act or a selection.**
  Presses, links, tabs, progress, selection, focus and table heads stay
  Ink, and the verdict tokens are unchanged. A blue-teal press or progress
  bar would read as part of the brand rather than as the page's act.
- **The brand appears nowhere but the places listed below.** No pattern,
  gradient or brand colour goes on an ordinary panel, so the brand stays a
  signature rather than a theme.

## The logo

- **The logo is the symbol beside the word, both drawn as outlines.** The
  symbol is three blades, each taller and broader than the one before. The
  letters are outlines, so no font change can move them, and the logo is
  never rebuilt from live text, recoloured, rotated or stretched.
- **The three blades stand for no steps, stages or directions.** The idea
  belongs to no single flow or subject, so no page maps the blades to one.
- **`packages/core` holds the marks as path data, and both clients draw
  them.** The web draws the symbol in `brand` and the word in the text
  colour. The phone draws the same paths through `react-native-svg`.
- **The symbol is drawn in three versions, picked by its height.** At 48px
  and up the symbol is the large one. From 20px to 47px the medium symbol
  has a thicker first blade, wider and even gaps and slightly deeper curves.
  At 24px the large symbol's first blade was a sliver and its curves were
  lost. `symbolPaths` in `packages/core` picks the version.
- **The logo always draws the medium symbol.** Every place shows the logo
  under 48px high.
- **Under 20px the symbol drops to two blades.** The favicon draws the two
  blades in the dark `brand` on the dark `brand-wash`. Three blades blur
  together at 16px.

## The line

- **The brand's line is `Practice that compounds.`** It names what the
  engine offers: practice whose gains build on the gains before them. The
  line belongs to the brand, so any page that shows the brand beside words
  uses this line. `packages/core` holds it as `BRAND_LINE` for both clients.
- **Inside the app the line is a paragraph, never a heading.** A page of the
  app that shows the line has its own title as the heading, as the login has
  `Sign in or sign up`.
- **On the website's opening the line is the headline.** The opening has no
  other title, and the line names what the product offers before the lead
  sentence says what it is.

## Where the brand appears

- **The main bar shows the logo at 24px high.** At 30px the word competed
  with the page's title. It links to Algorithms Overview with the name
  `Climbance home`. At phone width the symbol stands
  alone at 24px, since the bar has no room for the word.
- **A sitting's toolbar opens with the symbol at 24px**, before the link
  back. No other brand appears while the reader is working.
- **The phone's login screen shows the logo and the brand's line, and a
  sitting's bar the symbol.** The phone has no main bar, so its name
  appears on the login screen.
- **The phone's icon is the symbol in the dark `brand` on the dark
  `brand-wash`, a full square the platform rounds.** Android's adaptive icon
  keeps the symbol inside the launcher's safe circle, and its monochrome
  layer draws the symbol in white.
- **The hero sits on `brand-wash`, its text in `brand-deep`.** The symbol
  stands at its right in `brand`, 250px or the hero's height if less, cut
  off by the bottom edge. The symbol hides when the hero is narrower than
  42rem. Its press stays Ink, since
  the press is the page's act. No new page gains a hero for the brand's sake.
- **The web login's left half is the brand side**, on `brand-wash`. It
  holds the logo at 28px high, named `Climbance`, and the brand's line in
  `brand-deep`. At its foot stands the symbol in `brand`, up to 400px high,
  its blades on the bottom edge. The symbol shrinks in a short window, so it
  never reaches the line.
- **Under 768px the brand side becomes a band over the form**, holding the
  logo and the line. The symbol is left out, since it would push the sign-in
  buttons below the fold on a phone.
- **In the band the line reads in the body role at medium weight**, 8px under
  the logo. The form's title is the page's heading, so the line steps down
  under it, as on the phone app's login. At the headline size the logo, the
  line and the title read as three bold lines of one size, and none led.
- **A solving submission opens the solved panel under the code**, on both
  clients. The heading reads `Solved in <time>` where the timer ran, and
  `Solved` where it did not. The lines under it say what the solve earned,
  and the presses follow. `../pages/problems/problem/screen.md` gives the
  lines and the presses. The problem's name and the count of cases passed
  live in the submission's tab, so the panel stays short in the area under
  the editor.
- **The solved panel reads in the dark scheme's tokens in either scheme**:
  the dark `brand-wash` ground, the dark `brand-deep` text and the dark
  `brand` symbol. The panel then stands apart from the light rows of the
  Cases and Results tabs beside it.

