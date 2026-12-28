import ast
import asyncio
import sys
import time
from collections.abc import Callable, Generator
from contextlib import asynccontextmanager, contextmanager
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from helpers import browsing
from pydantic import JsonValue
from sqlalchemy import delete, text, update

from climb.broker import create_app
from climb.broker.container import LAB_ENTRY
from climb.calls import Reply
from climb.lab import flow, system
from climb.lab.clock import Clock
from climb.lab.current import filled
from climb.lab.flow import NewDelivery, NewValue, Plan, Step, flowed
from climb.lab.hosted import MODELS
from climb.lab.models import CallFailed, LabModels
from climb.lab.open_lab import OPEN_LAB
from climb.lab.scenario import Scenario
from climb.lab.session import opened
from climb.lab.system import (
    Connection,
    InvalidSystem,
    System,
    accepted,
    idle,
    operation_order,
    startable,
)
from climb.lab.table import (
    lab_connections,
    lab_inputs,
    lab_parts,
    lab_workers,
    labs,
)
from climb.schema import Configuration
from climb.schema.lab import Expects, LabChallenge, RequestState, Tier, WorkerInput

USER = "u-4f9c2a"
OTHER = "u-b71e03"
# simulated seconds per real second
FAST = 1e6
ADD = "def run(n, by=1):\n    return n + by\n"
DOUBLE = "def run(n):\n    return n * 2\n"
PAIR = "def run(left, right):\n    return [left, right]\n"
FAILS = "def run(n):\n    raise KeyError(n)\n"


def built(
    workers: dict[str, str], *connections: str, output: str | None, inputs: str = "n"
) -> System:
    """A system, each connection written `source > worker.input`."""
    ends = [each.replace(" > ", ".").split(".") for each in connections]
    return System.model_validate(
        {
            "inputs": inputs.split(),
            "workers": workers,
            "connections": [
                {"source": source, "worker": worker, "input": name} for source, worker, name in ends
            ],
            "output": output,
        }
    )


SINGLE = built({"add": ADD}, "n > add.n", output="add")
CHAIN = built({"b": DOUBLE, "a": ADD}, "n > a.n", "a > b.n", output="b")
BRANCHES = built(
    {"join": PAIR, "a": ADD, "b": DOUBLE},
    "n > a.n", "n > b.n", "a > join.left", "b > join.right",
    output="join",
)  # fmt: skip


def taken(system: System) -> dict[str, list[WorkerInput]]:
    """Each worker's inputs, read from its code as a session would."""

    def of(code: str) -> list[WorkerInput]:
        functions = [each for each in ast.parse(code).body if isinstance(each, ast.FunctionDef)]
        given = next(each.args for each in functions if each.name[0] != "_")
        required = len(given.args) - len(given.defaults)
        return [
            WorkerInput(name=each.arg, optional=at >= required)
            for at, each in enumerate(given.args)
        ]

    return {part: of(code) for part, code in system.workers.items()}


def scenario(system: System = SINGLE, **changed: JsonValue) -> Scenario:
    """A challenge, each input 3."""
    given: dict[str, Any] = {
        "id": "add-one", "type": "challenge", "title": "Add one",
        "description": "A sum is wrong.", "goal": "Every sum is right.",
        "system": system, "inputs": dict.fromkeys(system.inputs, 3),
        "worker_inputs": taken(system),
    }  # fmt: skip
    return Scenario(**given | changed)


def challenge(of: Scenario) -> LabChallenge:
    """The scenario as the seed stores it."""
    held = of.model_dump(exclude={"type"})
    return LabChallenge(**held, draft=False, position=0, retired=False)


def current(client) -> dict[str, Any]:
    """The lab last used, or a first open lab."""
    if labs := client.get("/api/labs").json():
        return client.get(f"/api/labs/{labs[0]['id']}").json()
    body = {"scenario": OPEN_LAB.id, "client_id": "first"}
    return client.post("/api/labs", json=body).json()


def versions(lab: dict[str, Any]) -> dict[str, Any]:
    """What a page showing the lab sends with a request."""
    kinds = ("workers", "inputs")
    names = {each["id"]: each["name"] for of in kinds for each in lab[of]}
    return {
        "workers": {each["id"]: each["worker_revision"] for each in lab["workers"]},
        "inputs": {each["id"]: each["version"] for each in lab["inputs"]},
        "names": names,
        "connections": lab["connections"],
        "output": lab["output"],
    }


def id_of(lab: dict[str, Any], name: str) -> str:
    (found,) = [each["id"] for each in (*lab["workers"], *lab["inputs"]) if each["name"] == name]
    return found


def sent(client: TestClient, client_id: str = "c1"):
    """A request through the lab as the page that just loaded it shows it."""
    lab = current(client)
    body = {"client_id": client_id, "versions": versions(lab)}
    return client.post(f"/api/labs/{lab['id']}/requests", json=body)


def laid(client: TestClient, system: System, **inputs: JsonValue) -> str:
    """The user's lab, its parts replaced by this system and these inputs. Each
    part's id is its name."""
    root, lab_id = client.app.state.root, current(client)["id"]
    with root.begin() as conn:
        # past the keys: earlier requests name the revisions of these parts
        conn.execute(text("SET LOCAL session_replication_role = replica"))
        for table in (lab_connections, lab_inputs, lab_workers, lab_parts):
            conn.execute(delete(table).where(table.c.lab_id == lab_id))
        conn.execute(text("SET LOCAL session_replication_role = origin"))
        conn.execute(update(labs).where(labs.c.id == lab_id).values(output=system.output))
        filled(conn, lab_id, system, inputs or {"n": 3}, taken(system))
    return lab_id


def send(client: TestClient, system: System, client_id: str = "c1", **inputs: JsonValue):
    laid(client, system, **inputs)
    return sent(client, client_id)


@contextmanager
def practising(database, user_id: str) -> Generator[TestClient]:
    """Held open, so a request goes on between two calls, on a fast clock."""
    with browsing(database, user_id, features=["lab"]) as client:
        client.app.state.lab_runs.pace = FAST
        yield client


def ended(client: TestClient, lab_id: str | None = None):
    """The lab's latest request, once it has ended."""
    path = f"/api/labs/{lab_id or current(client)['id']}/requests/latest"
    deadline = time.monotonic() + 20
    while (read := client.get(path).json()) and read["state"] == "running":
        assert time.monotonic() < deadline, read
        time.sleep(0.01)
    return read


class Ran:
    """A request driven with no store: each step it would have recorded."""

    def __init__(self) -> None:
        self.steps: list[Step] = []
        self.state: RequestState | None = None

    async def through(
        self,
        asked: System,
        inputs: dict[str, Any],
        broker: str | None = None,
        *,
        clock: Clock | None = None,
        models: LabModels | None = None,
    ):
        plan = Plan(asked, 0.0)
        self.steps = [plan.begun(inputs)]

        async def record(step: Step) -> None:
            self.steps.append(step)

        clock = clock or Clock(0.0, FAST)
        self.state = await flowed(plan, clock, record, broker=broker, models=models)
        return self

    @property
    def workers(self) -> dict[str, str]:
        return {id: worker for step in self.steps for id, worker in step.operations.items()}

    @property
    def values(self) -> dict[str, NewValue]:
        return {each.id: each for step in self.steps for each in step.values}

    @property
    def deliveries(self) -> list[NewDelivery]:
        return [each for step in self.steps for each in step.deliveries]

    def started(self) -> dict[str, float]:
        return {self.workers[step.started]: step.at for step in self.steps if step.started}

    def operations(self) -> list[tuple[str, dict[str, Any], Any]]:
        """Each one's worker, inputs and output, in the order they ended."""
        outputs = {each.operation_id: each.value for each in self.values.values()}
        return [
            (
                self.workers[step.ended],
                {
                    each.input: self.values[each.value_id].value
                    for each in self.deliveries
                    if each.operation_id == step.ended
                },
                outputs.get(step.ended),
            )
            for step in self.steps
            if step.ended
        ]

    @property
    def output(self) -> JsonValue:
        (answer,) = [each for each in self.deliveries if each.operation_id is None]
        return self.values[answer.value_id].value


@pytest.fixture(scope="module", params=["direct", "through the broker"])
def broker(request: pytest.FixtureRequest, serve: Callable[[FastAPI], str]) -> str | None:
    """No broker, or one whose container is a local subprocess."""
    if request.param == "direct":
        return None
    return serve(
        create_app(
            clear=lambda: None,
            pull=lambda: None,
            stop=lambda _: None,
            lab_spawn=lambda _: [sys.executable, "-c", LAB_ENTRY],
        )
    )


@pytest.mark.parametrize(
    ("asked", "output", "operations"),
    [
        (SINGLE, 4, [("add", {"n": 3}, 4)]),
        (CHAIN, 8, [("a", {"n": 3}, 4), ("b", {"n": 4}, 8)]),
        (
            BRANCHES,
            [4, 6],
            [("a", {"n": 3}, 4), ("b", {"n": 3}, 6), ("join", {"left": 4, "right": 6}, [4, 6])],
        ),
    ],
    ids=["single", "chain", "branches"],
)
async def test_a_request_answers_its_output_and_records_each_operation(
    asked: System,
    output: JsonValue,
    operations: list[tuple[str, dict[str, Any], Any]],
    broker: str | None,
):
    ran = await Ran().through(asked, {"n": 3}, broker)
    assert (ran.state, ran.output) == (RequestState.FINISHED, output)
    assert ran.operations() == operations


async def test_a_failing_worker_ends_the_request_with_its_error(broker: str | None):
    asked = built({"a": ADD, "b": FAILS, "c": DOUBLE}, "n > a.n", "a > b.n", "b > c.n", output="c")
    ran = await Ran().through(asked, {"n": 3}, broker)
    assert ran.state is RequestState.FAILED
    assert [worker for worker, _, _ in ran.operations()] == ["a", "b"]
    assert "KeyError: 4" in (ran.steps[-1].error or "")


async def test_a_millisecond_of_work_is_a_simulated_second():
    nap = "import time\n\n\ndef run(n):\n    time.sleep(n)\n"
    ran = await Ran().through(built({"nap": nap}, "n > nap.n", output="nap"), {"n": 0.05})
    assert 50 <= ran.steps[-1].at - ran.started()["nap"] < 1000


async def test_a_worker_starts_a_simulated_second_after_its_last_input_was_sent():
    ran = await Ran().through(CHAIN, {"n": 3})
    ends = {ran.workers[step.ended]: step.at for step in ran.steps if step.ended}
    started = ran.started()

    assert started["a"] == 1 and started["b"] == ends["a"] + 1
    assert [(each.sent, each.arrives) for each in ran.deliveries] == [
        (0, 1),
        (ends["a"], ends["a"] + 1),
        (ends["b"], ends["b"] + 1),
    ]


async def test_two_workers_ready_at_once_run_one_after_the_other():
    ran = await Ran().through(BRANCHES, {"n": 3})
    ends = {ran.workers[step.ended]: step.at for step in ran.steps if step.ended}
    started = ran.started()

    assert started["a"] == 1 and started["b"] == ends["a"]
    # the last of its two inputs to arrive
    assert started["join"] == ends["b"] + 1


async def test_a_worker_with_no_input_starts_at_once():
    asked = built({"add": "def run(n=1):\n    return n\n"}, output="add")
    ran = await Ran().through(asked, {"n": 3})
    assert ran.started() == {"add": 0} and ran.output == 1


async def test_the_clock_waits_for_a_sandbox_that_starts_late(monkeypatch: pytest.MonkeyPatch):
    clock = Clock(0.0, FAST)
    seen = []

    @asynccontextmanager
    async def late(workers: dict[str, str], *, broker: str | None):
        await asyncio.sleep(0.05)
        seen.append(clock.now)
        async with opened(workers, broker=broker) as session:
            yield session

    monkeypatch.setattr(flow, "opened", late)
    plan = Plan(SINGLE, 0.0)
    plan.begun({"n": 3})

    async def record(step: Step) -> None:
        pass

    await flowed(plan, clock, record)
    assert seen == [1.0]


async def test_a_worker_keeps_nothing_between_requests():
    counts = "_seen = []\n\n\ndef run(n):\n    _seen.append(n)\n    return len(_seen)\n"
    asked = built({"count": counts}, "n > count.n", output="count")
    assert [(await Ran().through(asked, {"n": 0})).output for _ in range(2)] == [1, 1]


@pytest.mark.parametrize(
    ("asked", "said"),
    [
        (built({"a": ADD}, "m > a.n", output="a"), "starts at m, which is not in the system"),
        (built({"a": ADD}, "n > a.n", "n > b.n", output="a"), "ends at b, which is not a worker"),
        (built({"a": ADD}, "n > a.n", "n > a.n", output="a"), "a has two connections to its input"),
        (built({"a": ADD}, "n > a.n", output="n"), "output comes from n, which is not a worker"),
        (built({"n": ADD}, "n > n.n", output="n"), "n names two things"),
        (built({"a": ADD}, "n > a.n", output="a", inputs="n n"), "n names two things"),
        (built({"a": ADD}, "a > a.n", output="a"), "form a loop: a → a."),
        (built({"a": ADD, "b": ADD}, "a > b.n", "b > a.n", output="a"), "form a loop: "),
    ],
)
async def test_a_misdescribed_system_is_refused_before_a_sandbox_starts(
    asked: System, said: str, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(system, "opened", None)
    with pytest.raises(InvalidSystem, match=said):
        await accepted(asked)


@pytest.mark.parametrize(
    ("asked", "said"),
    [
        (built({"a": ADD}, "n > a.n", "n > a.to", output="a"), "a's input to, which its code"),
        (built({"a": ADD, "b": "x = 1\n"}, "n > a.n", output="a"), "b did not load: .*has none"),
    ],
)
async def test_connections_a_worker_s_code_does_not_fit_are_refused_before_any_operation(
    asked: System, said: str, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr("climb.lab.session.Session.run", None)
    with pytest.raises(InvalidSystem, match=said):
        await accepted(asked)


CRASHES = "import os\n\n\ndef run(n):\n    return n\n\n\nos._exit(3)\n"


async def test_a_worker_that_ends_its_process_keeps_the_next_from_loading(broker: str | None):
    asked = built({"a": CRASHES, "b": ADD}, "n > a.n", "a > b.n", output="b")
    with pytest.raises(InvalidSystem) as refused:
        await accepted(asked, broker=broker)
    first, second = str(refused.value).splitlines()
    assert first.startswith("a did not load") and second.startswith("b did not load")


def test_a_revision_names_what_the_system_is_and_not_how_it_is_listed():
    listed = BRANCHES.model_copy(
        update={
            "workers": dict(reversed(BRANCHES.workers.items())),
            "connections": BRANCHES.connections[::-1],
        }
    )
    assert listed.revision == BRANCHES.revision
    assert operation_order(listed) == operation_order(BRANCHES)
    edited = [
        BRANCHES.model_copy(update={"output": "a"}),
        BRANCHES.model_copy(update={"connections": BRANCHES.connections[1:]}),
        BRANCHES.model_copy(update={"workers": BRANCHES.workers | {"a": DOUBLE}}),
        BRANCHES.model_copy(update={"names": {"a": "first"}}),
    ]
    assert len({each.revision for each in [BRANCHES, *edited]}) == 5


def test_a_copy_has_ids_of_its_own_and_runs_in_the_same_order():
    """Two labs of one scenario give the same simulated times."""
    one, other = BRANCHES.copied(), BRANCHES.copied()
    assert not {*one.names} & {*other.names, *BRANCHES.workers, *BRANCHES.inputs}
    for each in (one, other):
        order = [each.name_of(part) for part in operation_order(each)]
        assert order == operation_order(BRANCHES)
        assert [each.name_of(part) for part in each.workers] == list(BRANCHES.workers)
        assert each.name_of(each.output) == BRANCHES.output


async def test_a_reason_says_the_name(broker: str | None):
    called = {"w1": "first", "w2": "second", "i1": "n"}
    crossed = built({"w1": ADD, "w2": ADD}, "i1 > w1.n", "w1 > w2.n", output="w2", inputs="i1")
    wrong = [crossed.connections[0], Connection(source="w1", worker="w2", input="m")]
    unfit = crossed.model_copy(update={"names": called, "connections": wrong})
    with pytest.raises(InvalidSystem) as refused:
        await accepted(unfit, broker=broker)
    said = "A connection ends at second's input m, which its code does not have."
    assert str(refused.value) == said

    failing = crossed.model_copy(update={"names": called, "workers": {"w1": FAILS, "w2": ADD}})
    ran = await Ran().through(failing, {"i1": 3}, broker)
    assert '"<first>"' in (ran.steps[-1].error or "")


async def test_the_open_lab_lists_the_inputs_its_code_has():
    assert await accepted(OPEN_LAB.system) == OPEN_LAB.worker_inputs


PAIRED = built({"a": ADD, "b": PAIR}, "n > a.n", "a > b.left", output="b")


@pytest.mark.parametrize(
    ("asked", "runs", "left"),
    [
        (BRANCHES, ["a", "b", "join"], []),
        (PAIRED, ["a"], [("b", ["right"], "b")]),
        # fed by an idle function, through an optional input too
        (
            built({"a": ADD, "b": ADD, "c": DOUBLE}, "n > b.n", "a > b.by", "b > c.n", output="c"),
            [],
            [("a", ["n"], "a"), ("b", [], "a"), ("c", [], "a")],
        ),
        # connections to inputs the code lacks, one of them closing a loop
        (built({"a": ADD}, "n > a.n", "a > a.gone", output="a"), ["a"], []),
        (built({"a": ADD}, "n > a.gone", output="a"), [], [("a", ["n"], "a")]),
        (built({"a": ADD, "b": DOUBLE}, "n > a.n", "n > b.n", output="a"), ["a", "b"], []),
        (built({"a": ADD}, "n > a.n", output=None), ["a"], []),
        (built({}, output=None), [], []),
    ],
)
def test_a_request_leaves_out_what_cannot_start(asked: System, runs, left):
    known = taken(asked)
    starting = startable(asked, known)

    assert operation_order(starting) == runs
    assert [(each.worker, each.missing, each.cause) for each in idle(asked, known)] == left
    assert starting.output == (asked.output if asked.output in runs else None)


def test_a_loop_is_refused_before_a_request_starts():
    looping = built({"a": ADD, "b": ADD}, "a > b.n", "b > a.n", output="a")
    with pytest.raises(InvalidSystem, match="form a loop"):
        startable(looping, taken(looping))


def test_two_parts_of_one_name_are_refused():
    twice = CHAIN.model_copy(update={"names": {"a": "same", "b": "same"}})
    with pytest.raises(InvalidSystem, match="same names two things"):
        operation_order(twice)


def test_the_route_answers_the_start_or_why_the_system_was_refused(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        assert send(client, CHAIN).status_code == 200
        assert ended(client)["output"] == 8

        refused = send(client, built({"add": ADD}, "add > add.n", output="add"), "c2")
        said = "The connections form a loop: add → add."
        assert (refused.status_code, refused.json()) == (422, {"detail": said})


def test_an_unfinished_system_runs_what_it_can(database, monkeypatch):
    """The reasons are the request's own, whatever the lab becomes later."""
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        assert send(client, PAIRED).status_code == 200
        ran = ended(client)
        assert (ran["state"], ran["output"]) == ("finished", None)
        assert ran["idle"] == [{"worker": "b", "missing": ["right"], "cause": "b"}]
        # nothing is sent to the idle function, or recorded of it
        assert [each["worker"] for each in ran["traces"]] == ["a"]
        assert [each["worker"] for each in ran["deliveries"]] == ["a"]

        laid(client, SINGLE)
        assert ended(client) == ran

        send(client, built({}, output=None), "c2")
        assert (ended(client)["state"], ended(client)["traces"]) == ("finished", [])


def test_the_open_lab_answers_beside_an_idle_function(database, monkeypatch):
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    starter = OPEN_LAB.system
    added = starter.model_copy(update={"workers": starter.workers | {"idle": DOUBLE}})
    with practising(database, USER) as client:
        send(client, added, **OPEN_LAB.inputs)
        ran = ended(client)
    assert ran["output"] == "The maximum pressure is 6 bar."
    assert [each["worker"] for each in ran["idle"]] == ["idle"]


def test_two_labs_run_at_once(database, broker, monkeypatch):
    """Through the broker too, whose slots every lab shares."""
    if broker is None:
        monkeypatch.delenv("CLIMB_BROKER", raising=False)
    else:
        monkeypatch.setenv("CLIMB_BROKER", broker)
    with practising(database, USER) as one, practising(database, OTHER) as other:
        for client in (one, other):
            client.app.state.lab_runs.pace = 0.5
        began = time.monotonic()
        for client in (one, other):
            assert send(client, SINGLE).status_code == 200
        assert [ended(client)["state"] for client in (one, other)] == ["finished"] * 2
    # each takes two deliveries, two seconds each: over eight, had one waited
    assert time.monotonic() - began < 7.8


def test_the_open_lab_answers_its_own_sample_request(database, monkeypatch):
    """In about three simulated seconds, one a delivery."""
    monkeypatch.delenv("CLIMB_BROKER", raising=False)
    with practising(database, USER) as client:
        assert sent(client).json()["state"] == "running"
        ran = ended(client)
    assert ran["output"] == "The maximum pressure is 6 bar."
    assert 3 <= ran["ended"] < 4 and len(ran["deliveries"]) == 4


async def test_an_edit_to_the_open_lab_s_splitter_alone_makes_every_answer_right():
    """The system is right about the first section alone, whatever is asked."""
    by_section = (
        "def run(report):\n    return ['#' + part for part in report.split('#') if part.strip()]\n"
    )
    given = OPEN_LAB.system
    edited = given.model_copy(update={"workers": given.workers | {"splitter": by_section}})
    pressures = {"north": 6, "south": 4, "east": 9, "west": 5}

    async def right(asked: System) -> list[str]:
        found = []
        for name, bar in pressures.items():
            question = f"What is the maximum pressure at pump station {name}?"
            done = await Ran().through(asked, OPEN_LAB.inputs | {"question": question})
            if f"{bar} bar" in str(done.output):
                found.append(name)
        return found

    assert await right(given) == ["north"]
    assert await right(edited) == list(pressures)


class Fake:
    """Every call waits `wait` simulated seconds. `delays` are the real seconds
    of each reply, and a missing one fails."""

    def __init__(self, clock: Clock, wait: float, *delays: float | None) -> None:
        self.clock, self.seconds, self.delays = clock, wait, list(delays)
        self.tiers: list[Tier] = []
        # the clock and the moment it runs to, as each call is sent and answered
        self.sent: list[tuple[float, float]] = []
        self.answered: list[tuple[float, float]] = []

    def wait(self, tier: Tier, prompt: str) -> float:
        return self.seconds

    def configuration(self, tier: Tier) -> Configuration:
        return MODELS[tier].configuration

    async def reply(self, tier: Tier, prompt: str, expects: Expects | None = None) -> Reply:
        self.tiers.append(tier)
        self.sent.append((self.clock.now, self.clock.until))
        delay = self.delays.pop(0)
        await asyncio.sleep(delay or 0)
        self.answered.append((self.clock.now, self.clock.until))
        if delay is None:
            raise CallFailed("The provider is down.")
        return Reply(text=f"{tier} {prompt}")


ASKS = built(
    {
        "ask": "from lab import call_model\n\n\ndef run(n):\n"
        "    first = call_model(n, tier='small').text\n"
        "    return call_model(first, tier='large').text\n"
    },
    "n > ask.n",
    output="ask",
)


@pytest.mark.parametrize("skipped", [False, True], ids=["normal speed", "fast-forward"])
async def test_each_wait_joins_the_simulated_duration(skipped: bool, broker: str | None):
    """The first reply is early and the second late, at 10,000 simulated
    seconds a second."""
    clock = Clock(0.0, 1e4)
    if skipped:
        clock.skip()
    models = Fake(clock, 4000, 0.0, 0.9)
    ran = await Ran().through(ASKS, {"n": "a"}, broker, clock=clock, models=models)

    assert (ran.state, ran.output) == (RequestState.FINISHED, "large small a")
    assert models.tiers == [Tier.SMALL, Tier.LARGE]
    assert 8000 < ran.steps[-1].at - ran.started()["ask"] < 8200
    if not skipped:
        # the code went on before the first reply was due
        assert models.sent[1][0] < 4000
    # and the clock stood still at the moment the late one was due
    now, due = models.answered[1]
    assert now == due and 8000 < due < 8200


async def test_a_failed_call_reaches_the_code_once_it_is_due():
    clock = Clock(0.0, FAST)
    ran = await Ran().through(ASKS, {"n": "a"}, clock=clock, models=Fake(clock, 4000, None))
    assert ran.state is RequestState.FAILED
    assert "The provider is down." in (ran.steps[-1].error or "")
    assert 4000 < ran.steps[-1].at < 4200


async def test_a_crash_after_a_wait_keeps_the_wait():
    code = ASKS.workers["ask"].replace("    return", "    import os; os._exit(3)\n    return")
    clock = Clock(0.0, FAST)
    asked = built({"ask": code}, "n > ask.n", output="ask")
    ran = await Ran().through(asked, {"n": "a"}, clock=clock, models=Fake(clock, 4000, 0.3))
    assert "exit 3" in (ran.steps[-1].error or "")
    # 300 real ms of waiting would be 300 simulated seconds of code
    assert 4000 < ran.steps[-1].at < 4300


@pytest.mark.parametrize("call", ["n, tier='huge'", "'', tier='small'"])
async def test_a_call_never_sent_used_no_tokens(call: str):
    code = (
        "from lab import ModelError, call_model\n\n\ndef run(n):\n    try:\n"
        f"        call_model({call})\n    except ModelError as error:\n"
        "        raise ValueError([error.input_tokens, error.output_tokens]) from None\n"
    )
    clock = Clock(0.0, FAST)
    asked = built({"ask": code}, "n > ask.n", output="ask")
    ran = await Ran().through(asked, {"n": "a"}, clock=clock, models=Fake(clock, 4000))
    assert "ValueError: [0, 0]" in (ran.steps[-1].error or "")


async def test_an_unknown_tier_is_refused_and_waits_for_nothing():
    code = "from lab import call_model\n\n\ndef run(n):\n    call_model(n, tier='huge')\n"
    clock = Clock(0.0, FAST)
    asked = built({"ask": code}, "n > ask.n", output="ask")
    ran = await Ran().through(asked, {"n": "a"}, clock=clock, models=Fake(clock, 4000))
    assert "There is no model tier 'huge'. Use 'small' or 'large'." in (ran.steps[-1].error or "")
    assert ran.steps[-1].at < 1000
