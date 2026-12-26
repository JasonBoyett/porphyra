import type { EventCalendarResponse } from "@porphyra/frontend/api/types"
import { datePartInTimeZone } from "@/lib/date-time"
import { pendingState } from "../planning/event-sessions/pending"
import type { CalendarDayMarker, CalendarEntry, CalendarEntryGroup } from "./types"

const markerRank: Record<CalendarDayMarker, number> = {
	severe: 0,
	warning: 1,
	planned: 2,
	open: 3,
}

const markerOf = (entry: CalendarEntry): CalendarDayMarker => {
	if (entry.kind === "planned") return "planned"
	return entry.urgency ?? "open"
}

/** Lower sorts first: severe alerts, then warnings, then everything else. */
const listRank = (entry: CalendarEntry) => {
	const marker = markerOf(entry)
	return marker === "severe" || marker === "warning" ? markerRank[marker] : 2
}

export const compareEntries = (a: CalendarEntry, b: CalendarEntry) =>
	listRank(a) - listRank(b) || Date.parse(a.startsAt) - Date.parse(b.startsAt)

/**
 * Merge planned events and expected-but-unplanned dates into one list. Each
 * entry lands on the calendar day it has in its own campus time zone.
 */
export const buildEntries = (calendar: EventCalendarResponse, now: number): CalendarEntry[] => {
	const manageable = new Set(calendar.manageableCampusIds)

	const planned = calendar.planned.flatMap((event) => {
		const sessions = event.sessions?.length ? event.sessions : [undefined]
		// A session that was never confirmed does not happen.
		const happening = sessions.filter(
			(session) => !session || pendingState(session, now) !== "lapsed",
		)
		return happening.map((session): CalendarEntry => {
			const startsAt = session?.startsAt ?? event.startsAt
			const showSession = session && (sessions.length > 1 || session.name !== event.title)
			return {
				kind: "planned",
				key: session ? `session-${session.id}` : `event-${event.id}`,
				groupKey: sessions.length > 1 ? `event-${event.id}` : undefined,
				eventId: event.id,
				sessionId: showSession ? session.id : undefined,
				sessionName: showSession && session.name !== event.title ? session.name : undefined,
				isPending: session?.isPending ?? false,
				isChurchWide: event.isChurchWide,
				anchorStartsAt: session?.dayOffset ? event.startsAt : undefined,
				title: event.title,
				campusName: event.campusName,
				timeZone: event.timeZone,
				startsAt,
				dayKey: datePartInTimeZone(new Date(startsAt), event.timeZone),
				status: event.status,
				isFullyStaffed: event.isFullyStaffed,
			}
		})
	})

	const occurrenceOf = (date: EventCalendarResponse["openDates"][number]) =>
		`series-${date.seriesId}-${date.originalOccurrenceAt ?? date.startsAt}`
	const sessionCounts = new Map<string, number>()
	for (const date of calendar.openDates) {
		const occurrence = occurrenceOf(date)
		sessionCounts.set(occurrence, (sessionCounts.get(occurrence) ?? 0) + 1)
	}

	const open = calendar.openDates.map((date): CalendarEntry => ({
		kind: "open",
		groupKey: (sessionCounts.get(occurrenceOf(date)) ?? 0) > 1 ? occurrenceOf(date) : undefined,
		key: `${occurrenceOf(date)}-${date.templateSessionId ?? ""}`,
		originalOccurrenceAt: date.originalOccurrenceAt ?? undefined,
		sessionName: date.sessionName ?? undefined,
		anchorStartsAt:
			date.originalOccurrenceAt &&
			datePartInTimeZone(new Date(date.originalOccurrenceAt), date.timeZone) !==
				datePartInTimeZone(new Date(date.startsAt), date.timeZone)
				? date.originalOccurrenceAt
				: undefined,
		seriesId: date.seriesId,
		isChurchWide: date.isChurchWide,
		title: date.title,
		campusName: date.campusName,
		timeZone: date.timeZone,
		startsAt: date.startsAt,
		dayKey: datePartInTimeZone(new Date(date.startsAt), date.timeZone),
		urgency: date.urgency,
		canManage: manageable.has(date.campusId),
	}))

	return [...planned, ...open].sort(compareEntries)
}

/**
 * Gather the sessions of one larger event, where its first entry was listed. An
 * entry that is an event of its own stays as it is.
 */
export const groupEntries = (entries: CalendarEntry[]): (CalendarEntry | CalendarEntryGroup)[] => {
	const groups = new Map<string, CalendarEntryGroup>()
	return entries.flatMap((entry): (CalendarEntry | CalendarEntryGroup)[] => {
		if (!entry.groupKey) return [entry]
		const listed = groups.get(entry.groupKey)
		if (listed) {
			listed.sessions.push(entry)
			return []
		}
		const group = { key: entry.groupKey, sessions: [entry] }
		groups.set(group.key, group)
		return [group]
	})
}

/** The most pressing marker for each day that has at least one entry. */
export const markersByDay = (entries: CalendarEntry[]) => {
	const markers = new Map<string, CalendarDayMarker>()
	for (const entry of entries) {
		const marker = markerOf(entry)
		const current = markers.get(entry.dayKey)
		if (current === undefined || markerRank[marker] < markerRank[current]) {
			markers.set(entry.dayKey, marker)
		}
	}
	return markers
}
