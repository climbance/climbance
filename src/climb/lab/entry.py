"""The entry process of a lab session: loads workers, then runs one operation
per line of standard input. `docs/architecture/api/lab.md` gives the lines.

Imports nothing from the package, since the broker sends this file alone.
"""

import ast
import inspect
import json
import linecache
import os
import signal
import sys
import threading
import time
import traceback
from collections.abc import Callable
from dataclasses import asdict, dataclass
from types import FrameType, ModuleType
from typing import IO, Any, Protocol, TypeGuard, cast

# one operation's output or one call's prompt, encoded, and the part of an
# error that is kept
OUTPUT_BYTES = 1 << 20
ERROR_CHARS = 4000


class Expired(BaseException):
    """Outside `Exception`, so a worker catching that cannot swallow it."""


class Timer:
    """The limit on one run of a worker's code, and how long the code took.
    `pause` and `resume` leave a wait out of both."""

    def __init__(self, limit_ms: int) -> None:
        self.limit_ms = limit_ms
        self.elapsed_ms = 0.0
        self._since = 0
        self._running = False
        signal.signal(signal.SIGALRM, self._expire)

    def run[T](self, call: Callable[[], T]) -> T:
        self.elapsed_ms = 0.0
        self.resume()
        try:
            return call()
        finally:
            self.pause()

    def pause(self) -> None:
        if self._running:
            self._running = False
            self.elapsed_ms += (time.perf_counter_ns() - self._since) / 1e6
            signal.setitimer(signal.ITIMER_REAL, 0)

    def resume(self) -> None:
        left = self.limit_ms - self.elapsed_ms
        # a timer set to zero never fires
        if left <= 0:
            raise Expired
        self._running, self._since = True, time.perf_counter_ns()
        signal.setitimer(signal.ITIMER_REAL, left / 1000)

    def _expire(self, _signum: int, _frame: FrameType | None) -> None:
        # one that fires as the code pauses is caught by `resume`
        if self._running:
            raise Expired


class ModelError(Exception):
    """A call to a model that failed or was refused. It used no tokens unless
    the lab says otherwise, and none is a count nobody reported."""

    input_tokens: int | None = 0
    output_tokens: int | None = 0
    # what the model wrote, where it wrote anything
    text: str | None = None


@dataclass(frozen=True)
class Reply:
    text: str
    # none where the provider reported none
    input_tokens: int | None
    output_tokens: int | None
    # no field, so a reply to a call without `json` goes on as it always did
    data = None


@dataclass(frozen=True)
class JsonReply(Reply):
    data: object  # pyright: ignore[reportIncompatibleVariableOverride]


class Form(Protocol):
    """What is used of a Pydantic class."""

    __name__: str

    def model_json_schema(self) -> dict[str, Any]: ...

    def model_validate_json(self, _text: str, /) -> object: ...


def is_class(value: object) -> TypeGuard[Form]:
    """Whether `value` is a Pydantic class. The worker imported Pydantic if it
    is, and the entry process never does: that takes longer than most code."""
    pydantic = sys.modules.get("pydantic")
    return (
        pydantic is not None and isinstance(value, type) and issubclass(value, pydantic.BaseModel)
    )


def schema_of(form: Form) -> dict[str, Any]:
    schema: dict[str, Any] = form.model_json_schema()
    if "$ref" in schema:
        # a class that contains itself: one provider refuses a reference here
        name = schema.pop("$ref").rpartition("/")[2]
        schema = schema["$defs"][name] | schema
    json.dumps(schema, ensure_ascii=False).encode()
    return schema


def mismatch(form: Form, faulty: list[Any]) -> str:
    """Where a reply departs from its class, in Pydantic's words."""
    faults = [f"{'.'.join(map(str, each['loc'])) or 'the reply'}: {each['msg']}" for each in faulty]
    more = f" And {len(faults) - 5} more." if len(faults) > 5 else ""
    return f"The reply does not match {form.__name__}. {'; '.join(faults[:5])}.{more}"


class Models:
    """The worker's calls, one line out and one line back. `open` while an
    operation runs. The lab checks each call again on its own side."""

    def __init__(self, timer: Timer, into: IO[str], send: Callable[[str], None]) -> None:
        self.open = False
        self._timer, self._into, self._send = timer, into, send

    def call(self, prompt: object, tier: object, form: object) -> Reply:
        if threading.current_thread() is not threading.main_thread():
            raise ModelError("call_model cannot be called from another thread.")
        if not self.open:
            raise ModelError("call_model works only while the function runs, not as it loads.")
        if not isinstance(prompt, str) or not isinstance(tier, str):
            raise TypeError("call_model takes the prompt and the tier as text.")
        if form is False:
            form = None
        if form is not None and form is not True and not is_class(form):
            raise TypeError(
                "json takes True or a Pydantic class."
                + (" Describe the reply as a class, not as a schema." * isinstance(form, dict))
            )
        # refuses half of a surrogate pair, which no reader of the line accepts
        prompt.encode()
        expects = schema_of(form) if is_class(form) else form
        call = json.dumps({"prompt": prompt, "tier": tier, "expects": expects})
        if len(call) > OUTPUT_BYTES + 100:
            raise ModelError(f"The prompt is over the limit of {OUTPUT_BYTES} bytes.")
        self._timer.pause()
        self._send(f'{{"call": {call}, "elapsed_ms": {self._timer.elapsed_ms}}}')
        answer = json.loads(self._into.readline())
        self._timer.resume()
        used = answer["input_tokens"], answer["output_tokens"]
        if "failed" in answer:
            failed = ModelError(answer["failed"])
            failed.input_tokens, failed.output_tokens = used
            failed.text = answer["text"]
            raise failed
        if form is None:
            return Reply(answer["text"], *used)
        if is_class(form):
            return JsonReply(answer["text"], *used, self._matched(form, answer["text"], used))
        return JsonReply(answer["text"], *used, json.loads(answer["text"]))

    def _matched(self, form: Form, text: str, used: tuple[int | None, int | None]) -> object:
        """The reply as an object of its class. The lab hears whether it was
        one, since only this process has the class."""
        data, said = None, None
        try:
            data = form.model_validate_json(text)
        except sys.modules["pydantic"].ValidationError as error:
            said = mismatch(form, error.errors(include_url=False))
        self._timer.pause()
        self._send(json.dumps({"checked": said, "elapsed_ms": self._timer.elapsed_ms}))
        self._timer.resume()
        if said is None:
            return data
        failed = ModelError(said)
        failed.input_tokens, failed.output_tokens = used
        failed.text = text
        raise failed


def lab_module(models: Models) -> ModuleType:
    """What a worker imports as `lab`."""

    # keyword-only, so that later options join it in any order
    def call_model(prompt: str, *, tier: str, json: object = None) -> Reply:
        """Ask the small or the large model, and wait for its reply. `json` is
        True for any JSON, or a Pydantic class the reply has to match."""
        return models.call(prompt, tier, json)

    module = ModuleType("lab")
    # an error names a function by its qualified name, and a class by its module
    call_model.__qualname__ = "call_model"
    for each in (call_model, ModelError, Reply):
        each.__module__ = "lab"
        setattr(module, each.__name__, each)
    return module


def public_function(tree: ast.Module) -> str:
    """The name of the worker's one public function."""
    names = {
        node.name
        for node in tree.body
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef) and node.name[0] != "_"
    }
    if not names:
        raise ValueError("A worker needs one public function, and this code has none.")
    if len(names) > 1:
        raise ValueError(
            f"A worker needs one public function, and this code has {len(names)}: "
            f"{', '.join(sorted(names))}. Start a helper's name with an underscore."
        )
    return names.pop()


def load(name: str, code: str) -> Callable[..., Any]:
    source = f"<{name}>"
    # a compiled string has no file a traceback could read its lines from
    linecache.cache[source] = (len(code), None, code.splitlines(keepends=True), source)
    tree = ast.parse(code, source)
    function = public_function(tree)
    # registered under its own name: `dataclasses` looks its class's module up
    module = sys.modules[source] = ModuleType(source)
    exec(compile(tree, source, "exec"), module.__dict__)
    return module.__dict__[function]


def inputs_of(function: Callable[..., Any]) -> dict[str, list[str]]:
    """Every input, and those with a default, which can be left out."""
    variadic = (inspect.Parameter.VAR_POSITIONAL, inspect.Parameter.VAR_KEYWORD)
    parameters = inspect.signature(function).parameters.values()
    named = [each for each in parameters if each.kind not in variadic]
    return {
        "inputs": [each.name for each in named],
        "optional": [each.name for each in named if each.default is not each.empty],
    }


def described(error: BaseException, name: str, limit_ms: int) -> str:
    """The error as a traceback prints it, over the worker's own frames."""
    if isinstance(error, Expired):
        return f"{name} ran past its limit of {limit_ms} ms."
    try:
        report = traceback.TracebackException.from_exception(error)
        report.stack = traceback.StackSummary.from_list(
            [frame for frame in report.stack if frame.filename == f"<{name}>"]
        )
        return "".join(report.format())[-ERROR_CHARS:]
    except Exception:
        return f"{type(error).__name__} in {name}"


def fields(output: object) -> dict[str, Any]:
    """A reply returned whole goes on as its fields, and so does an object of a
    Pydantic class."""
    if isinstance(output, Reply):
        return asdict(output)
    if is_class(type(output)):
        return cast(Any, output).model_dump(mode="json")
    raise TypeError(f"Object of type {type(output).__name__} is not JSON serializable")


def encoded(output: object) -> str:
    try:
        line = json.dumps(output, allow_nan=False, default=fields)
    except (TypeError, ValueError, RecursionError) as error:
        raise ValueError(f"The output cannot be sent as JSON: {error}") from None
    if len(line) > OUTPUT_BYTES:
        raise ValueError(f"The output is over the limit of {OUTPUT_BYTES} bytes.")
    return line


def operate(worker: Callable[..., Any], name: str, inputs: dict[str, Any], timer: Timer) -> str:
    try:
        output = encoded(timer.run(lambda: worker(**inputs)))
    except BaseException as error:
        failed = {"error": described(error, name, timer.limit_ms), "elapsed_ms": timer.elapsed_ms}
        return json.dumps(failed)
    return f'{{"output": {output}, "elapsed_ms": {timer.elapsed_ms}}}'


def streams() -> tuple[IO[str], IO[str]]:
    """The session's own streams, taken from the workers: a worker's print
    would otherwise land among the results."""
    into, out = os.fdopen(os.dup(0)), os.fdopen(os.dup(1), "w")
    os.dup2(2, 1)
    silent = os.open(os.devnull, os.O_RDONLY)
    os.dup2(silent, 0)
    os.close(silent)
    return into, out


def serve(into: IO[str], out: IO[str]) -> None:
    def send(line: str) -> None:
        out.write(line + "\n")
        out.flush()

    header = json.loads(into.readline())
    timer = Timer(header["limit_ms"])
    models = Models(timer, into, send)
    sys.modules["lab"] = lab_module(models)
    # thrown away: the first call after a container boots otherwise runs on
    # pages gVisor has not touched yet
    operate(lambda: 0, "", {}, timer)
    send('{"ready": true}')

    workers: dict[str, Callable[..., Any]] = {}
    for name, code in header["workers"].items():
        try:
            workers[name] = timer.run(lambda name=name, code=code: load(name, code))
            send(json.dumps(inputs_of(workers[name])))
        except BaseException as error:
            send(json.dumps({"error": described(error, name, timer.limit_ms)}))

    for line in into:
        asked = json.loads(line)
        models.open = True
        answer = operate(workers[asked["worker"]], asked["worker"], asked["inputs"], timer)
        models.open = False
        send(answer)


if __name__ == "__main__":
    serve(*streams())
