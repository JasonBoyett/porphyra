# Date and time contract

Porphyra separates local scheduling values from persisted instants.

## Scheduling

- Every event has an authoritative IANA `timeZone`.
- Campus events default to the selected campus zone. Existing events do not change when a campus zone changes.
- Event starts, ends, and team call times enter the API as `WallClockDateTime` values: a naive local calendar value plus optional `earlier` or `later` DST disambiguation.
- The backend resolves wall-clock values in the event zone. It rejects nonexistent DST times, unresolved ambiguous times, invalid zones, and event ends before starts.
- Changing a draft event zone requires an explicit preservation policy. Scheduling edits currently support `preserve_wall_time`.

## Persistence and transport

- Event and call-time instants are stored as UTC-aware values. `UTCDateTime` restores UTC awareness after SQLite/Turso reads and rejects naive writes.
- API responses return UTC-aware ISO instants and the event's explicit `timeZone`.
- Generated API types and operations are the client contract. Clients must not parse wall-clock form values with `Date`, infer an editor zone, or hand-build endpoint payloads.
- Date-only values remain calendar dates; they are not UTC-midnight instants.

## Presentation

- Administration and edit views use event-local time.
- In-person volunteer views show event-local time first with an explicit zone, and device-local time second when it differs.
- Online volunteer views reverse that priority. Calendar-specific views must use the selected calendar zone as primary when implemented.
- Secondary displays include a date when conversion changes the calendar day. Formatting resolves offsets and abbreviations at the displayed instant.
- Presentation preferences never mutate scheduling data.

Recurring schedules must retain local wall time, recurrence rules, and IANA zone, then resolve each occurrence independently. They must not add fixed UTC intervals to generate local weekly occurrences.

## Event sessions

Every session of an event is equal. The event's local start date is day zero,
and the event starts and ends with the earliest confirmed session on that day.
Adding, moving or deleting a session refreshes the event's start, and its doors
keep their distance from it. At least one session stays on day zero; to remove
the last one, cancel the event.

A session's persisted `SessionTime` JSON contains a signed `day_offset`
(default zero), a local `starts_at` time without a UTC offset, and optional
positive `duration_minutes`. For example, a Friday evening rehearsal for a Sunday event
has `{"day_offset": -2, "starts_at": "19:00:00", "duration_minutes": 60}`.
A Tuesday debrief uses offset 2.

Add the offset to the local date before resolving the time in the event zone.
Apply the duration to the resulting UTC instant. A repeated time requires an
explicit earlier or later choice, stored alongside the JSON. The indexed local
day supports calendar queries and is recalculated when the event moves.

A crew that serves several sessions has one call time each day: its call for
the first session it serves that day.

A shift belongs to one team: it is that team's crew over several sessions. A
team can have more than one, such as a morning and an evening crew that share a
sound check. Adding a session to a shift adds the team there if it is missing,
with its call time moved to match. Older shifts that name no team apply to every
team until one of them is changed, which gives each team its own.

Changing a crew's roles makes the same change at every session it still serves.
Roles that were set up differently at one session, and are not part of the
change, stay as they are. A new call time is saved on the crew's first session
that day, whichever of its sessions was open.

The session template editor follows the same rule. Two crews of one team are
separate teams wherever they meet. A template session's team can therefore name
the shift it is for (`shiftId`), and the same team can appear once for each.
Without a shift, a team's setup is for every crew it has at that session.

Building access and public admission are optional event-level instants. Both
use the same wall-clock input policy as event times. Omitting a door field on
update preserves it, and sending null clears it. A session or team call before
building access is allowed and prompts a keyholder reminder.
