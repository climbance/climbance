"""Writing one retrieval task, as states: `cli/ai-task-generation/states.md`."""

from collections import Counter
from collections.abc import Callable, Iterable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime

from climb_harness import AITask as HarnessTask
from climb_harness import Case, Grading

from climb.ai_tasks import gate, sites
from climb.ai_tasks.decision import Measuring, measured
from climb.ai_tasks.served import RUNS, ServerGrades, tokens_of
from climb.ai_tasks.slices import CHUNK, SLICES, candidates, fact_span, slice_of, split
from climb.ai_tasks.store import AIDraftStore, AIOutcomeLog, AITaskStore
from climb.calls import CallLog, Transport
from climb.ids import new_id
from climb.schema import (
    AICallSite,
    AIDraft,
    AIDraftCase,
    AIGate,
    AIGrading,
    AISet,
    AISiteOutcome,
    AITask,
    AITaskCase,
    AITaskKind,
    AIWritingState,
    Call,
    Component,
    MachineProvenance,
    PlantedFact,
)

# the corpus's calls: a shape and how many documents (or pairs) each asks for
PLAN = (
    ("plain", 10),
    ("codes", 40),
    ("split", 40),
    ("pairs", 10),
    ("plain", 10),
    ("pairs", 10),
    ("plain", 10),
)
# the least count of cases per slice, across both sets
LEAST = 15
QUERY_PASSES = 3  # the first pass and two more for a short slice
KEYS_PER_CALL = 5
VISIBLE_SHARE = 0.2
METRIC = "recall_at_k"
K = 5

type Grade = Callable[[HarnessTask, str, str], Grading]

State = AIWritingState


@dataclass(frozen=True)
class Fixed:
    """The fixed components, the models they are graded under, and the
    configurations the sites are asked at."""

    reference: str
    baseline: str
    models: dict[str, str]
    corpus: sites.Configuration = sites.CORPUS_DEFAULT
    queries: sites.Configuration = sites.QUERIES_DEFAULT
    key: sites.Configuration = sites.KEY_DEFAULT
    # the hosted model `generate` is answered by, on a kind that generates
    generation: sites.Configuration | None = None


@dataclass
class Writing:
    transport: Transport
    log: CallLog
    drafts: AIDraftStore
    tasks: AITaskStore
    outcomes: AIOutcomeLog
    fixed: Fixed
    grade: Grade
    workers: int = 4
    # measures the design decision once the task lands; `climb ai-task
    # measure` fills a task it failed on
    measuring: Measuring | None = None
    say: Callable[[str], None] = print

    def write(self, draft: AIDraft) -> AIDraft:
        """Carries the draft forward from its state, to landing, rejection, or
        the step it is held at."""
        steps = {
            State.DRAFTED: self.case,
            State.CASED: self.slice,
            State.SLICED: self.confirm,
            State.CONFIRMED: self.graded,
            State.GRADED: self.land,
        }
        if not self.begun(draft):
            draft = self.corpus(draft)
        else:
            draft = draft.model_copy(update={"held": None})
        if (
            draft.state is State.GRADED
            and draft.landing_calls is None
            and isinstance(self.grade, ServerGrades)
            and self.grade.generation is not None
        ):
            draft = draft.model_copy(update={"state": State.CONFIRMED})
        self.drafts.put(draft)
        while draft.state in steps and draft.held is None:
            draft = steps[draft.state](draft)
            self.drafts.put(draft)
            self.say(f"{draft.id}: {draft.state}" + (f", held: {draft.held}" if draft.held else ""))
        if draft.state is State.REJECTED:
            self.record(draft, None)
        return draft

    def begun(self, draft: AIDraft) -> bool:
        return bool(draft.documents)

    def corpus(self, draft: AIDraft) -> AIDraft:
        earlier = [task.setting for task in self.tasks.tasks("retrieval")]
        first, *rest = PLAN
        answered = [self._corpus_call(first, None, earlier, [], draft.seed)]
        setting = answered[0][0].setting
        titles = [d.title for d in answered[0][0].documents]
        with ThreadPoolExecutor(self.workers) as pool:

            def later(one: tuple[str, int]) -> tuple[sites.Corpus, Call]:
                return self._corpus_call(one, setting, [], titles, draft.seed)

            answered += pool.map(later, rest)
        documents: list[dict[str, str]] = []
        facts: list[PlantedFact] = []
        for (shape, _), (corpus, _) in zip(PLAN, answered, strict=True):
            for written in corpus.documents:
                doc = f"{shape[0]}{len(documents):03d}"
                documents.append({"id": doc, "text": written.text, "shape": shape})
                facts += [
                    PlantedFact(document_id=doc, text=f)
                    for f in written.facts
                    if fact_span(written.text, f) is not None
                ]
        update: dict[str, object] = {
            "setting": setting,
            "documents": documents,
            "facts": facts,
            "corpus_call_ids": [call.id for _, call in answered],
        }
        if not facts:
            update |= {"state": State.REJECTED, "gate": AIGate.NO_VALUE}
        return draft.model_copy(update=update)

    def _corpus_call(
        self,
        one: tuple[str, int],
        setting: str | None,
        earlier: list[str],
        titles: list[str],
        seed: int,
    ) -> tuple[sites.Corpus, Call]:
        shape, count = one
        corpus, call = sites.write_corpus(
            self.transport,
            self.log,
            shape=shape,
            count=count,
            setting=setting,
            earlier_settings=earlier,
            titles=titles,
            seed=seed,
            configuration=self.fixed.corpus,
        )
        return corpus, call

    def _aims(self, draft: AIDraft) -> list[str]:
        """The slice each fact's query is asked for. A fact crossing a chunk
        boundary is asked plainly, so the code reads it as `split` alone."""
        shapes = {d["id"]: d["shape"] for d in draft.documents}
        texts = {d["id"]: d["text"] for d in draft.documents}
        aims: list[str] = []
        plain = 0
        for fact in draft.facts:
            shape = shapes[fact.document_id]
            span = fact_span(texts[fact.document_id], fact.text)
            if shape == "codes":
                aims.append("identifier")
            elif shape == "pairs":
                aims.append("distractor")
            elif shape == "split" or (span is not None and span[0] // CHUNK != span[1] // CHUNK):
                aims.append("split")
            else:
                aims.append(("typical", "paraphrase")[plain % 2])
                plain += 1
        return aims

    def case(self, draft: AIDraft, wanted: set[str] | None = None) -> AIDraft:
        """A query per fact not yet asked. Given `wanted` slices, a query per
        fact aimed at one of them that no live case of its own reached."""
        aims = self._aims(draft)
        asked = {c.fact for c in draft.cases}
        reached = {
            c.fact
            for c, found in zip(draft.cases, self.slices(draft), strict=True)
            if c.dropped is None and found == c.aim
        }
        by_doc: dict[str, list[tuple[int, str, str]]] = {}
        for n, fact in enumerate(draft.facts):
            again = wanted is not None and aims[n] in wanted and n not in reached
            if n in asked and not again:
                continue
            by_doc.setdefault(fact.document_id, []).append((n, fact.text, aims[n]))
        texts = {d["id"]: d["text"] for d in draft.documents}

        def one(doc: str) -> tuple[dict[int, str], Call]:
            return sites.write_queries(
                self.transport,
                self.log,
                document=texts[doc],
                facts=by_doc[doc],
                configuration=self.fixed.queries,
            )

        cases = list(draft.cases)
        failed = 0
        with ThreadPoolExecutor(self.workers) as pool:
            for answered in pool.map(tried(one), by_doc):
                if answered is None:
                    failed += 1
                    continue
                queries, call = answered
                cases += [
                    AIDraftCase(fact=n, aim=aims[n], input=q, query_call_id=call.id)
                    for n, q in sorted(queries.items())
                    if q.strip()
                ]
        held = f"{failed} query calls failed" if failed else None
        return draft.model_copy(
            update={
                "cases": cases,
                "state": State.CASED,
                "query_passes": draft.query_passes + 1,
                "held": held,
            }
        )

    def slices(self, draft: AIDraft) -> list[str]:
        texts = {d["id"]: d["text"] for d in draft.documents}
        return [
            slice_of(c.input, draft.facts[c.fact].document_id, draft.facts[c.fact].text, texts)
            for c in draft.cases
        ]

    def slice(self, draft: AIDraft) -> AIDraft:
        # code decides each slice on every read, so the step stores nothing
        return draft.model_copy(update={"state": State.SLICED})

    def confirm(self, draft: AIDraft) -> AIDraft:
        texts = {d["id"]: d["text"] for d in draft.documents}
        waiting = [
            i for i, c in enumerate(draft.cases) if c.dropped is None and c.key_call_id is None
        ]
        batches = [waiting[i : i + KEYS_PER_CALL] for i in range(0, len(waiting), KEYS_PER_CALL)]

        def one(batch: list[int]) -> tuple[dict[int, str | None], Call]:
            shown: list[tuple[int, str, list[tuple[str, str]]]] = []
            for i in batch:
                c = draft.cases[i]
                key = draft.facts[c.fact].document_id
                listed = candidates(c.input, key, texts, draft.seed)
                shown.append((i, c.input, [(doc, texts[doc]) for doc in listed]))
            return sites.name_keys(
                self.transport, self.log, queries=shown, configuration=self.fixed.key
            )

        cases = list(draft.cases)
        failed = 0
        with ThreadPoolExecutor(self.workers) as pool:
            for answered in pool.map(tried(one), batches):
                if answered is None:
                    failed += 1
                    continue
                named, call = answered
                for i, doc in named.items():
                    key = draft.facts[cases[i].fact].document_id
                    cases[i] = cases[i].model_copy(
                        update={
                            "named": doc,
                            "key_call_id": call.id,
                            "dropped": None if doc == key else "key disagreed",
                        }
                    )
        draft = draft.model_copy(update={"cases": cases})
        if failed:
            return draft.model_copy(update={"held": f"{failed} key calls failed"})
        short = self.short(draft)
        if not short:
            return draft.model_copy(update={"state": State.CONFIRMED})
        if draft.query_passes >= QUERY_PASSES:
            return draft.model_copy(update={"state": State.REJECTED, "gate": AIGate.TOO_FEW})
        self.say(f"{draft.id}: short of {LEAST} cases on {', '.join(sorted(short))}")
        return self.case(draft, wanted=short)

    def counts(self, draft: AIDraft) -> Counter[str]:
        return Counter(
            found
            for c, found in zip(draft.cases, self.slices(draft), strict=True)
            if c.dropped is None and c.key_call_id is not None
        )

    def short(self, draft: AIDraft) -> set[str]:
        counts = self.counts(draft)
        return {name for name in SLICES if counts[name] < LEAST}

    def task_cases(self, draft: AIDraft, ai_task_id: str) -> list[AITaskCase]:
        kept = [
            (c, found)
            for c, found in zip(draft.cases, self.slices(draft), strict=True)
            if c.dropped is None and c.key_call_id is not None
        ]
        sets = split([name for _, name in kept], draft.seed, VISIBLE_SHARE)
        return [
            AITaskCase(
                id=new_id(),
                ai_task_id=ai_task_id,
                position=n,
                input=c.input,
                expected=[draft.facts[c.fact].document_id],
                slice=name,
                set=AISet(sets[n]),
            )
            for n, ((c, name), _) in enumerate(zip(kept, sets, strict=True))
        ]

    def harness_task(self, draft: AIDraft, cases: Iterable[AITaskCase]) -> HarnessTask:
        # graded at no threshold: the gate sets the bar from these scores
        return HarnessTask(
            id=draft.id,
            interface="retrieval",
            metric=METRIC,
            metric_params={"k": K},
            interface_params={"k": K},
            bar=0.0,
            floors=dict.fromkeys(SLICES, 0.0),
            token_budget=draft.token_budget,
            index_budget=draft.index_budget,
            # in id order, as a regrade from the stored task reads them
            documents=tuple({"id": d["id"], "text": d["text"]} for d in _by_id(draft)),
            cases=tuple(
                Case(
                    id=c.id,
                    input=c.input,
                    expected=tuple(c.expected),
                    slice=c.slice,
                    set=c.set.value,
                )
                for c in cases
            ),
        )

    def graded(self, draft: AIDraft) -> AIDraft:
        cases = self.task_cases(draft, draft.id)
        task = self.harness_task(draft, cases)
        gradings: list[AIGrading] = []
        for component, code in (
            (Component.REFERENCE, self.fixed.reference),
            (Component.BASELINE, self.fixed.baseline),
        ):
            for which in AISet:
                try:
                    runs = [self.grade(task, code, which.value) for _ in range(RUNS)]
                except Exception as failed:
                    # a provider's failure: a fault of the grading, not a score
                    return draft.model_copy(update={"held": f"{component} failed: {failed}"[:300]})
                if failed := next((r.error for r in runs if r.error), None):
                    return draft.model_copy(update={"held": f"{component} failed: {failed[:300]}"})
                if any(_scores(r) != _scores(runs[0]) for r in runs):
                    return draft.model_copy(update={"held": f"{component}'s gradings differ"})
                gradings += [_grading(draft.id, component, which, n, r) for n, r in enumerate(runs)]
                self.say(
                    f"{draft.id}: {component} {which} {runs[0].score:.3f} {runs[0].slice_scores}"
                )
        calls = self.grade.calls.pop(task.id, []) if isinstance(self.grade, ServerGrades) else []
        return draft.model_copy(
            update={"gradings": gradings, "landing_calls": calls, "state": State.GRADED}
        )

    def land(self, draft: AIDraft) -> AIDraft:
        hidden = {g.component: g for g in draft.gradings if g.set is AISet.HIDDEN and g.run == 0}
        ref, base = hidden[Component.REFERENCE], hidden[Component.BASELINE]
        if any(_over(draft, g) for g in draft.gradings if g.component is Component.REFERENCE):
            return draft.model_copy(update={"state": State.REJECTED, "gate": AIGate.OVER_BUDGET})
        counts = Counter(c.slice for c in self.task_cases(draft, draft.id) if c.set is AISet.HIDDEN)
        found = gate.thresholds(
            (ref.score, ref.slice_scores), (base.score, base.slice_scores), dict(counts)
        )
        if found is None:
            return draft.model_copy(update={"state": State.REJECTED, "gate": AIGate.NOT_SEPARATED})
        ai_task_id = new_id()
        task = self.stored(draft, ai_task_id, found)
        gradings = [
            _judged(g.model_copy(update={"id": new_id(), "ai_task_id": ai_task_id}), found, draft)
            for g in draft.gradings
        ]
        cases = self.task_cases(draft, ai_task_id)
        landed = draft.model_copy(
            update={"state": State.LANDED, "ai_task_id": ai_task_id, "landing_calls": None}
        )
        with self.tasks.root.transaction():
            self.tasks.land(task, cases, gradings, draft.landing_calls)
            self.record(draft, ai_task_id)
            self.drafts.put(landed)
        if self.measuring is not None:
            measured(self.tasks, self.measuring, task, cases, self.say)
        self.say(f"{draft.id}: landed as {ai_task_id}, bar {found.bar}, floors {found.floors}")
        return landed

    def stored(self, draft: AIDraft, ai_task_id: str, found: gate.Thresholds) -> AITask:
        return AITask(
            id=ai_task_id,
            created_at=datetime.now(UTC),
            kind=AITaskKind.RETRIEVAL,
            writing_id=draft.id,
            setting=draft.setting,
            interface="retrieval",
            metric=METRIC,
            metric_params={"k": K},
            interface_params={"k": K},
            bar=found.bar,
            floors=found.floors,
            documents={d["id"]: d["text"] for d in _by_id(draft)},
            seed=draft.seed,
            visible_share=VISIBLE_SHARE,
            reference_code=self.fixed.reference,
            baseline_code=self.fixed.baseline,
            models=self.fixed.models,
            token_budget=draft.token_budget,
            index_budget=draft.index_budget,
        )

    def record(self, draft: AIDraft, ai_task_id: str | None) -> None:
        """One outcome per site that answered, citing its last call. The
        draft's gates are the draft's, since no site's answer decided them."""
        by_site = {
            AICallSite.CORPUS: draft.corpus_call_ids,
            AICallSite.QUERIES: [c.query_call_id for c in draft.cases],
            AICallSite.KEY: [c.key_call_id for c in draft.cases if c.key_call_id],
        }
        for site, ids in by_site.items():
            ids = list(dict.fromkeys(ids))
            call = self.log.get(ids[-1]) if ids else None
            if call is None:
                continue
            dropped = sum(
                1 for c in draft.cases if site is AICallSite.KEY and c.dropped == "key disagreed"
            )
            self.outcomes.append(
                AISiteOutcome(
                    id=new_id(),
                    created_at=datetime.now(UTC),
                    site=site,
                    writing_id=draft.id,
                    ai_task_id=ai_task_id,
                    calls=len(ids),
                    dropped=dropped,
                    **MachineProvenance.of(call).model_dump(),
                )
            )


def tried[T, R](one: Callable[[T], R]) -> Callable[[T], R | None]:
    def tried(item: T) -> R | None:
        try:
            return one(item)
        except Exception:
            return None

    return tried


def _scores(grading: Grading) -> tuple[object, ...]:
    return grading.score, grading.slice_scores, tokens_of(grading)


def _grading(writing: str, component: Component, which: AISet, run: int, g: Grading) -> AIGrading:
    return AIGrading(
        id=new_id(),
        created_at=datetime.now(UTC),
        ai_task_id=writing,
        component=component,
        set=which,
        run=run,
        score=g.score,
        slice_scores=g.slice_scores,
        under_floor=[],
        passed=False,
        tokens=g.tokens,
        most_tokens=g.most_tokens,
        index_tokens=g.index_tokens,
        over_budget=g.over_budget,
    )


def _over(draft: AIDraft, grading: AIGrading) -> bool:
    """The grading spent over either of the draft's budgets."""
    index = draft.index_budget is not None and (grading.index_tokens or 0) > draft.index_budget
    return bool(grading.over_budget) or index


def _judged(grading: AIGrading, found: gate.Thresholds, draft: AIDraft) -> AIGrading:
    under = [name for name, score in grading.slice_scores.items() if score < found.floors[name]]
    passed = grading.score >= found.bar and not under and not _over(draft, grading)
    return grading.model_copy(update={"under_floor": under, "passed": passed})


def _by_id(draft: AIDraft) -> list[dict[str, str]]:
    return sorted(draft.documents, key=lambda d: d["id"])


def new_draft(
    seed: int,
    token_budget: int | None = None,
    index_budget: int | None = None,
    kind: AITaskKind = AITaskKind.RETRIEVAL,
) -> AIDraft:
    return AIDraft(
        id=new_id(),
        state=State.DRAFTED,
        kind=kind,
        seed=seed,
        token_budget=token_budget,
        index_budget=index_budget,
    )
