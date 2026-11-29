from pathlib import Path

from authoring import found
from test_module_check_concepts import URL, concept, module

from climb.knowledge.authoring import check
from climb.knowledge.authoring.design.selfcheck import Check

WITNESS = (Path(__file__).parent / "fixtures" / "design" / "cache-or-replica.witness").read_text()
PREMISES = {
    "rate": 1500,
    "writes": 0.05,
    "keys": 1000,
    "s": 1.0,
    "ttl": 30.0,
    "db_ms": 4.0,
    "workers": 4,
    "lag": 0.5,
    "net": 0.001,
}
OUTPUT = (Path(__file__).parent / "fixtures" / "design" / "cache-or-replica.out").read_text()
CLAIM = (
    "At 1,500 requests a second, a cache-aside keeps the p99 under 50 ms,"
    " and one read replica does not."
)


def traded(**fields) -> dict:
    plain = {k: v for k, v in concept().items() if k not in ("witness", "output")}
    return (
        plain
        | {
            "claim": CLAIM,
            "source": URL,
            "design_witness": WITNESS,
            "premises": PREMISES,
            "output": OUTPUT,
        }
        | fields
    )


def test_a_trade_off_claim_its_witness_holds_is_accepted(tmp_path):
    """Rule 37: the key is computed by the run, not typed."""
    report = check(module(tmp_path, traded()), other_versions=False, fresh=True).report

    assert found(report.errors, 37) == []
    assert found(report.errors, 27) == []


def test_a_load_moved_near_the_turning_point_is_refused(tmp_path):
    """Rule 37: at 1,100 a second, one replica meets the bound at 80% of it."""
    moved = traded(premises=PREMISES | {"rate": 1100})

    errors = found(check(module(tmp_path, moved), other_versions=False).report.errors, 37)

    assert errors == [
        "[37] concepts/t/sub.toml while-retests: the design witness ends"
        " 'refused: rate at 80% gives no key', not holds: <design>"
    ]


def test_a_claim_naming_another_design_is_refused(tmp_path):
    """Rule 37: the claim must name the design the witness holds."""
    other = traded(claim="One read replica keeps the p99 under 50 ms.")

    errors = found(check(module(tmp_path, other), other_versions=False).report.errors, 37)

    assert errors == [
        "[37] concepts/t/sub.toml while-retests: the claim does not name cache-aside,"
        " the design the witness holds"
    ]


def test_a_design_using_a_kind_that_failed_its_check_is_refused(tmp_path, monkeypatch):
    """Rule 37: a kind off its closed form proves nothing."""
    failed = Check("cache TTL hit ratio", ("Cache",), 0.3, 0.2, 0.02)
    monkeypatch.setattr("climb.knowledge.authoring.designs.analytic", lambda: [failed])

    report = check(module(tmp_path, traded()), other_versions=False, fresh=True).report

    assert found(report.errors, 37) == [
        "[37] the witness core: FAIL cache TTL hit ratio: 0.3 against 0.2 (±2%)",
        "[37] concepts/t/sub.toml while-retests: uses Cache, which failed the core's checks",
    ]


def test_a_design_witness_needs_numbers_for_premises_and_no_witness(tmp_path):
    """Rule 37: the premises are what the moves scale."""
    bad = traded(premises={"rate": "fast"}, witness="print(1)")

    errors = found(check(module(tmp_path, bad), run=False).report.errors, 37)

    assert errors == [
        "[37] concepts/t/sub.toml while-retests: a design_witness beside a witness",
        "[37] concepts/t/sub.toml while-retests: premises are not an inline table of numbers",
    ]
