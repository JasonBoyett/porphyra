import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

_EVENT_CADENCE = timedelta(weeks=1)


def maintain_seed_dates(
    path: Path | None = None, *, now: datetime | None = None
) -> bool:
    """Keep future and relative past seed events aligned with the current date."""
    data_path = path or Path(__file__).with_name("data.json")
    data = json.loads(data_path.read_text())
    current_time = now or datetime.now(UTC)
    changed = False

    for church in data["churches"]:
        for event_key in ("campusEvents", "churchEvents"):
            events = church.get(event_key, [])
            for event in events:
                if event.get("relativeTo") is not None:
                    continue
                starts_at = datetime.fromisoformat(event["startsAt"])
                if starts_at >= current_time:
                    continue

                elapsed_weeks = (current_time - starts_at) // _EVENT_CADENCE
                advance_by = _EVENT_CADENCE * (elapsed_weeks + 1)
                _shift_event_dates(event, advance_by)
                changed = True

            for event in events:
                relative_to = event.get("relativeTo")
                if relative_to is None:
                    continue
                anchor = next(
                    (
                        candidate
                        for candidate in events
                        if candidate["title"] == relative_to
                    ),
                    None,
                )
                if anchor is None:
                    raise ValueError(
                        f'Seed event "{event["title"]}" references unknown event '
                        f'"{relative_to}".'
                    )
                target_start = datetime.fromisoformat(anchor["startsAt"]) + timedelta(
                    weeks=event.get("relativeWeeks", -1)
                )
                starts_at = datetime.fromisoformat(event["startsAt"])
                if starts_at == target_start:
                    continue
                _shift_event_dates(event, target_start - starts_at)
                changed = True

    if changed:
        data_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")

    return changed


def _shift_event_dates(event: dict[str, Any], advance_by: timedelta) -> None:
    for date_key in ("startsAt", "endsAt"):
        if event.get(date_key) is not None:
            event[date_key] = _shift_iso_date(event[date_key], advance_by)

    for ministry in event.get("ministries", []):
        for team in ministry.get("teams", []):
            if team.get("callTime") is not None:
                team["callTime"] = _shift_iso_date(team["callTime"], advance_by)


def _shift_iso_date(value: str, advance_by: timedelta) -> str:
    return (datetime.fromisoformat(value) + advance_by).isoformat()
