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
- **Under 24px the symbol drops to two blades.** The favicon draws the two
  blades in the dark `brand` on the dark `brand-wash`. Three blades blur
  together at 16px.

## Where the brand appears

- **The main bar shows the logo at 24px high.** At 30px the word competed
  with the page's title. It links to AI Engineering Overview with the name
  `Climbance home`. At phone width the symbol stands
  alone at 24px, since the bar has no room for the word.
- **A sitting's toolbar opens with the symbol at 24px**, before the link
  back. No other brand appears while the reader is working.
- **The phone's login screen shows the logo, and a sitting's bar the
  symbol.** The phone has no main bar, so its name appears on the login
  screen.
- **The phone's icon is the symbol in the dark `brand` on the dark
  `brand-wash`, a full square the platform rounds.** Android's adaptive icon
  keeps the symbol inside the launcher's safe circle, and its monochrome
  layer draws the symbol in white.
- **The hero sits on `brand-wash`, its text in `brand-deep`.** The symbol
  stands at its right in `brand`, 250px or the hero's height if less, cut
  off by the bottom edge. The symbol hides when the hero is narrower than
  42rem. Its press stays Ink, since
  the press is the page's act. No new page gains a hero for the brand's sake.
- **A solving submission opens the solved panel under the code**, on both
  clients. The heading reads `Solved in <time>` where the timer ran, and
  `Solved` where it did not. The problem's name follows on one line, cut
  with an ellipsis, and a screen reader still reads the whole name. The
  count of cases passed reads in the passed verdict's colour. A long title
  then cannot push the panel's presses out of the results pane. The next
  rung is the main press where a card offers one, and `Browse problems` the
  second or the only one.
- **The solved panel reads in the dark scheme's tokens in either scheme**:
  the dark `brand-wash` ground, the dark `brand-deep` text and the dark
  `brand` symbol. The panel then stands apart from the light results it
  replaces, and its count keeps a verdict colour that holds AA on the ground.

