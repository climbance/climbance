# The knowledge home

The page at `/knowledge`, the root of Knowledge, and the phone's Home screen.
The home asks for Continue, names the focus, and lists the modules.

[`home.md`](home.md) draws the page at low fidelity.

## The act

- **The knowledge home asks for one act: Continue.** Continue starts the next
  queue. The line under the press counts the reviews due and the new
  questions left today, in the words the phone shows.
- **The press reads Start while the user's knowledge log holds no answer and
  no lesson mark.** A new user meets the press before studying anything, and
  Continue would name nothing it continues. The press starts the same queue
  under either label.
- **The home offers Exam as a second way in, at a lower weight.** A filtered
  queue starts from a module's page instead, where the groups it can serve
  are already drawn.
- **The home's header links the lessons and the certifications.** The two
  pages are destinations rather than acts, so each reads as a link, and the
  phone reaches them from its top bar.
- **The home names a lesson ready to read and a certification ready for its
  exam**, each as a link above the focus. Each link is the next step the
  rules would take, and a reader who never opens the lessons still meets it.

## The focus

- **The home names the focus above Continue, with three presses**: clear the
  focus, switch it between strict and relaxed, and raise today's limit.
  Clearing asks first, since aiming a focus again takes several presses on a
  module's page, as archiving a module asks first. A strict focus with reviews
  due elsewhere offers Review all due and keeps the focus set.
- **The home's focus opens what the focus covers.** A focus on a module, a
  topic or a subtopic opens the module's map, centred on the subtopic or the
  topic the focus names. The map draws the focus in the flame, so the reader
  sees where the focus sits among its prerequisites. A certification's focus
  opens the certification's conditions. The web names the map tab as
  `?tab=map` on the module's path.
- **The home raises today's limit and never sets the daily limit.** A raise
  answers today's practice, so the home offers it beside the focus. The daily
  limit is a standing choice, set on the settings page.

## The modules

- **The modules read below as rows, one per module not archived.** A row names
  the group next up with its passed share, and the reviews due, and opens the
  module's page. A paused module says so on its row.
- **The home lists the released modules in the shared Knowledge order.**
  AI Engineering comes first, followed by System Design, Algorithms and
  Python.
  `../../../../core-package/knowledge/queues.md` gives why one order holds on
  every device.
