# The spend page

The page at `/author/spend`, in the author area: what each part's model calls
cost. `../README.md` gives who reaches it.

- **The spend reads by the part whose record cites the call**, for the last 30
  days. A call record names no domain, as `../../../../cli/calls.md` gives, so
  the part is read from the record citing its `call_id`: generation by site,
  difficulty, the classifier, the matcher and the lab by tier. Replay calls
  with site outcomes count under their site. Calls without one of these
  citations read as `uncited`, including difficulty preview calls and module
  witness calls whose answers live in content files. Each call counts once even
  when several verdicts cite it. The page reports calls with unknown cost.
- **The spend has a page of its own, beside the product and the generation.**
  The spend is a figure the author measures, and it covers every part that
  makes calls. The generation page's spend per landed problem covers
  generation alone, as `../generation/README.md` gives.
