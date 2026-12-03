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
