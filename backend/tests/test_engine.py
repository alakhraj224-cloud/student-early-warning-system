from app.routes import evaluate


def test_early_warning_rules_match_frontend_thresholds():
    result = evaluate(
        {"attendance": 90, "marks": 85, "placement": 78},
        {"attendance": 62, "marks": 55, "placement": 42},
    )
    assert result["priority"] == "high"
    assert result["sudden"] is True
    assert [x["key"] for x in result["signals"]] == ["attendance", "marks", "placement"]


def test_two_medium_signals_escalate_to_high():
    result = evaluate(
        {"attendance": 90, "marks": 70, "placement": 70},
        {"attendance": 80, "marks": 60, "placement": 70},
    )
    assert result["priority"] == "high"


def test_below_threshold_creates_signal_without_large_drop():
    result = evaluate(
        {"attendance": 72, "marks": 60, "placement": 60},
        {"attendance": 72, "marks": 60, "placement": 60},
    )
    assert result["priority"] == "medium"
    assert result["checks"][0]["below"] is True


def test_no_warning_when_all_metrics_are_stable_and_in_range():
    result = evaluate(
        {"attendance": 90, "marks": 80, "placement": 75},
        {"attendance": 91, "marks": 81, "placement": 76},
    )
    assert result["priority"] is None
    assert result["signals"] == []
