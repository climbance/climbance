"""Writing one extraction task, as the states retrieval's follow:
`cli/ai-task-generation/extraction.md`."""

import json
from collections import Counter
from collections.abc import Iterable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import UTC, datetime

from climb_harness import AITask as HarnessTask
from climb_harness import Case, Generated, Generator, Grading, Recorded, Recording, grade
from climb_harness.extraction import check_schema, outcomes

from climb.ai_tasks import extraction_sites as xsites
from climb.ai_tasks import gate
from climb.ai_tasks.extraction_slices import SLICES, keyed, problem, slice_of
from climb.ai_tasks.slices import split
from climb.ai_tasks.writing import LEAST, QUERY_PASSES, VISIBLE_SHARE, Writing, tried
from climb.calls import CallLog, Transport, ask
from climb.ids import new_id
from climb.schema import (
    AICallSite,
    AIDraft,
    AIGate,
    AISet,
    AISiteOutcome,
    AITask,
    AITaskCase,
    AITaskKind,
    AIWritingState,
    Call,
    Configuration,
    ExtractionDocument,
    MachineProvenance,
)

# the hosted model an extraction task's components call: `sandbox/generation.md`
GENERATION = Configuration(
    model="deepseek/deepseek-v4.1-flash-1017", effort="none", pin="baidu/fp8", temperature=0.0
)
METRIC = "field_f1"
# the corpus's calls after the schema's: a shape, and how many documents
PLAN = tuple((shape, 12) for shape in SLICES for _ in range(2))
KEYS_PER_CALL = 5
NEEDED_TYPES = {"date", "number", "choice"}

State = AIWritingState


class ExtractionWriting(Writing):
    def begun(self, draft: AIDraft) -> bool:
        return bool(draft.extraction_schema)

    def schema(self, draft: AIDraft) -> xsites.Schema:
        return xsites.Schema(
            setting=draft.setting,
            kind=draft.document_kind,
            fields=[
                xsites.Field.model_validate({"values": [], **f}) for f in draft.extraction_schema
            ],
        )

    def corpus(self, draft: AIDraft) -> AIDraft:
        earlier = [task.setting for task in self.tasks.tasks(AITaskKind.EXTRACTION.value)]
        schema, call = xsites.write_schema(
            self.transport, self.log, earlier_settings=earlier, configuration=self.fixed.corpus
        )
        fields = xsites.as_fields(schema)
        update: dict[str, object] = {
            "setting": schema.setting,
            "document_kind": schema.kind,
            "extraction_schema": fields,
            "corpus_call_ids": [call.id],
        }
        try:
            check_schema(fields)
            if not {f["type"] for f in fields} >= NEEDED_TYPES:
                raise ValueError("a date, a number and a choice field are each needed")
        except ValueError as refused:
            self.say(f"{draft.id}: the schema was refused: {refused}")
            return draft.model_copy(
                update=update | {"state": State.REJECTED, "gate": AIGate.NO_VALUE}
            )
        return self.documents(draft.model_copy(update=update), PLAN)

    def documents(self, draft: AIDraft, plan: Iterable[tuple[str, int]]) -> AIDraft:
        """The shape calls of `plan`, each document checked by code."""
        schema = self.schema(draft)

        def one(asked: tuple[str, int]) -> tuple[str, list[xsites.Written], Call]:
            shape, count = asked
            written, call = xsites.write_documents(
                self.transport,
                self.log,
                schema=schema,
                shape=shape,
                count=count,
                configuration=self.fixed.corpus,
            )
            return shape, written, call

        found = list(draft.extraction)
        calls = list(draft.corpus_call_ids)
        failed = 0
        with ThreadPoolExecutor(self.workers) as pool:
            for answered in pool.map(tried(one), plan):
                if answered is None:
                    failed += 1
                    continue
                shape, written, call = answered
                calls.append(call.id)
                found += [self._document(draft, shape, w, call.id) for w in written]
        update: dict[str, object] = {
            "extraction": found,
            "corpus_call_ids": calls,
            "state": State.DRAFTED,
            "query_passes": draft.query_passes + 1,
            "held": f"{failed} corpus calls failed" if failed else None,
        }
        if not any(d.dropped is None for d in found) and not failed:
            update |= {"state": State.REJECTED, "gate": AIGate.NO_VALUE}
        return draft.model_copy(update=update)

    def _document(
        self, draft: AIDraft, shape: str, written: xsites.Written, call_id: str
    ) -> ExtractionDocument:
        by_name = {f.name: f for f in written.fields}
        spans = {f.name: f.span for f in written.fields if f.span is not None}
        dropped: str | None = None
        values: list[object] = []
        for f in draft.extraction_schema:
            answered = by_name.get(f["name"])
            try:
                values.append(keyed(f, answered.value if answered else None))
            except ValueError as refused:
                values.append(None)
                dropped = dropped or f"{f['name']}: {refused}"
        dropped = dropped or problem(draft.extraction_schema, written.text, values, spans)
        return ExtractionDocument(
            shape=shape,
            text=written.text or "(empty)",
            key=[json.dumps(v, ensure_ascii=False) for v in values],
            spans=spans,
            corpus_call_id=call_id,
            dropped=dropped,
        )

    def case(self, draft: AIDraft, wanted: set[str] | None = None) -> AIDraft:
        # each document is a case, so code alone reaches `cased`
        return draft.model_copy(update={"state": State.CASED})

    def found_slices(self, draft: AIDraft) -> list[str]:
        return [slice_of(draft.extraction_schema, d.text, d.key, d.spans) for d in draft.extraction]

    def confirm(self, draft: AIDraft) -> AIDraft:
        schema = self.schema(draft)
        waiting = [
            i for i, d in enumerate(draft.extraction) if d.dropped is None and d.key_call_id is None
        ]
        batches = [waiting[i : i + KEYS_PER_CALL] for i in range(0, len(waiting), KEYS_PER_CALL)]

        def one(batch: list[int]) -> tuple[dict[int, dict[str, str | None]], Call]:
            shown = [(i, draft.extraction[i].text) for i in batch]
            return xsites.read_keys(
                self.transport,
                self.log,
                schema=schema,
                documents=shown,
                configuration=self.fixed.key,
            )

        found = list(draft.extraction)
        failed = 0
        with ThreadPoolExecutor(self.workers) as pool:
            for answered in pool.map(tried(one), batches):
                if answered is None:
                    failed += 1
                    continue
                read, call = answered
                for i, values in read.items():
                    found[i] = self._confirmed(draft, found[i], values, call.id)
        draft = draft.model_copy(update={"extraction": found})
        if failed:
            return draft.model_copy(update={"held": f"{failed} key calls failed"})
        short = self.short(draft)
        if not short:
            return draft.model_copy(update={"state": State.CONFIRMED})
        if draft.query_passes >= QUERY_PASSES:
            return draft.model_copy(update={"state": State.REJECTED, "gate": AIGate.TOO_FEW})
        self.say(f"{draft.id}: short of {LEAST} cases on {', '.join(sorted(short))}")
        again = self.documents(draft, [(shape, 12) for shape in sorted(short)])
        return again.model_copy(update={"state": State.CASED}) if again.held is None else again

    def _confirmed(
        self,
        draft: AIDraft,
        document: ExtractionDocument,
        values: dict[str, str | None],
        call_id: str,
    ) -> ExtractionDocument:
        named: list[str] = []
        for f in draft.extraction_schema:
            try:
                named.append(json.dumps(keyed(f, values.get(f["name"])), ensure_ascii=False))
            except ValueError:
                named.append(json.dumps(values.get(f["name"]), ensure_ascii=False))
        found = outcomes(draft.extraction_schema, tuple(named), tuple(document.key))
        agreed = all(one in ("hit", "absent") for one in found)
        return document.model_copy(
            update={
                "named": named,
                "key_call_id": call_id,
                "dropped": None if agreed else "key disagreed",
            }
        )

    def kept(self, draft: AIDraft) -> list[tuple[ExtractionDocument, str]]:
        return [
            (d, name)
            for d, name in zip(draft.extraction, self.found_slices(draft), strict=True)
            if d.dropped is None and d.key_call_id is not None
        ]

    def counts(self, draft: AIDraft) -> Counter[str]:
        return Counter(name for _, name in self.kept(draft))

    def short(self, draft: AIDraft) -> set[str]:
        counts = self.counts(draft)
        return {name for name in SLICES if counts[name] < LEAST}

    def task_cases(self, draft: AIDraft, ai_task_id: str) -> list[AITaskCase]:
        kept = self.kept(draft)
        sets = split([name for _, name in kept], draft.seed, VISIBLE_SHARE)
        return [
            AITaskCase(
                id=new_id(),
                ai_task_id=ai_task_id,
                position=n,
                input=d.text,
                expected=d.key,
                slice=name,
                set=AISet(sets[n]),
            )
            for n, (d, name) in enumerate(kept)
        ]

    def harness_task(self, draft: AIDraft, cases: Iterable[AITaskCase]) -> HarnessTask:
        # graded at no threshold: the gate sets the bar from these scores
        return HarnessTask(
            id=draft.id,
            interface="extraction",
            metric=METRIC,
            bar=0.0,
            floors=dict.fromkeys(SLICES, 0.0),
            token_budget=draft.token_budget,
            documents=(),
            schema=tuple(draft.extraction_schema),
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

    def stored(self, draft: AIDraft, ai_task_id: str, found: gate.Thresholds) -> AITask:
        return AITask(
            id=ai_task_id,
            created_at=datetime.now(UTC),
            kind=AITaskKind.EXTRACTION,
            writing_id=draft.id,
            setting=draft.setting,
            interface="extraction",
            metric=METRIC,
            metric_params={},
            interface_params={},
            bar=found.bar,
            floors=found.floors,
            documents={},
            extraction_schema=draft.extraction_schema,
            seed=draft.seed,
            visible_share=VISIBLE_SHARE,
            reference_code=self.fixed.reference,
            baseline_code=self.fixed.baseline,
            models=self.fixed.models,
            generation=self.fixed.generation,
            token_budget=draft.token_budget,
        )

    def record(self, draft: AIDraft, ai_task_id: str | None) -> None:
        by_site = {
            AICallSite.CORPUS: draft.corpus_call_ids,
            AICallSite.KEY: [d.key_call_id for d in draft.extraction if d.key_call_id],
        }
        for site, ids in by_site.items():
            ids = list(dict.fromkeys(ids))
            call = self.log.get(ids[-1]) if ids else None
            if call is None:
                continue
            dropped = sum(
                1
                for d in draft.extraction
                if (site is AICallSite.KEY) == (d.dropped == "key disagreed") and d.dropped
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


def hosted(transport: Transport, log: CallLog, configuration: Configuration) -> Generator:
    """Each `generate` call answered by the hosted model, through the log."""

    def live(request: str) -> Generated:
        fields = json.loads(request)
        call, text = ask(
            transport,
            log,
            system=fields["system"],
            content=fields["prompt"],
            configuration=configuration,
            max_tokens=fields["max_tokens"],
        )
        if text is None:
            raise RuntimeError(call.error or "the provider answered nothing")
        return Generated(text, (call.input_tokens or 0) + (call.output_tokens or 0))

    return live


def _refused(request: str) -> Generated:
    raise RuntimeError("a replay asked for a call its recordings do not hold")


@dataclass
class ReplayedGrades:
    """The writing's `Grade` for a kind that generates: a component's first
    grading on a set is live and recorded, and its second replays the first's
    recordings, as `landing-gate.md` gives."""

    live: Generator
    recordings: dict[tuple[str, str, str], list[Recording]] = field(
        default_factory=dict[tuple[str, str, str], list[Recording]]
    )

    def __call__(self, task: HarnessTask, code: str, which: str) -> Grading:
        graded_set = "hidden" if which == "hidden" else "visible"
        key = (task.id, code, graded_set)
        if key in self.recordings:
            replay = Recorded(_refused, self.recordings.pop(key), lambda _: None)
            return grade(task, code, graded_set, generator=replay)
        kept: list[Recording] = []
        result = grade(task, code, graded_set, generator=Recorded(self.live, [], kept.append))
        self.recordings[key] = kept
        return result
