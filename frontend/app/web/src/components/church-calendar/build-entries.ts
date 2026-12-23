import type { EventCalendarResponse } from "@porphyra/frontend/api/types"
import { datePartInTimeZone } from "@/lib/date-time"
import type { CalendarDayMarker, CalendarEntry } from "./types"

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
export const buildEntries = (calendar: EventCalendarResponse): CalendarEntry[] => {
	const manageable = new Set(calendar.manageableCampusIds)

	const planned = calendar.planned.map((event): CalendarEntry => ({
		kind: "planned",
		key: `event-${event.id}`,
		eventId: event.id,
		title: event.title,
		campusName: event.campusName,
		timeZone: event.timeZone,
		startsAt: event.startsAt,
		dayKey: datePartInTimeZone(new Date(event.startsAt), event.timeZone),
		status: event.status,
		isFullyStaffed: event.isFullyStaffed,
	}))

	const open = calendar.openDates.map((date): CalendarEntry => ({
		kind: "open",
		key: `series-${date.seriesId}-${date.startsAt}`,
		seriesId: date.seriesId,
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
