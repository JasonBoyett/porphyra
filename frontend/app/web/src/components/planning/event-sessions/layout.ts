import type { EventSessionResponse } from "@porphyra/frontend/api/types"
import type { EventSessionsProps } from "./types"

/** What a session list needs: a saved date has it, and so does a template being edited. */
export type SessionPlan = Pick<EventSessionsProps["event"], "sessions" | "shifts" | "timeZone">
type Event = Pick<SessionPlan, "sessions" | "shifts">

export type SessionDay = { dayOffset: number; sessions: EventSessionResponse[] }

export const byStart = (a: EventSessionResponse, b: EventSessionResponse) =>
	Date.parse(a.startsAt) - Date.parse(b.startsAt)

/** Days in order, each with its sessions by start time. */
export function sessionsByDay(event: Pick<Event, "sessions">): SessionDay[] {
	const days = new Map<number, EventSessionResponse[]>()
	for (const session of [...(event.sessions ?? [])].sort(byStart)) {
		days.set(session.dayOffset, [...(days.get(session.dayOffset) ?? []), session])
	}
	return [...days]
		.sort(([a], [b]) => a - b)
		.map(([dayOffset, sessions]) => ({ dayOffset, sessions }))
}

const minutesOf = (localTime: string) => {
	const [hours, minutes] = localTime.split(":").map(Number)
	return hours * 60 + minutes
}

const clockTime = (minutes: number) =>
	`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`

const breakMinutes = 10
const lastStart = 23 * 60 + 45

/** The first quarter hour after a session where everyone serving it is free again. */
export function suggestedCloneTime(event: Event, original: EventSessionResponse) {
	const shared = new Set(
		(event.shifts ?? [])
			.filter((shift) => shift.sessionIds.includes(original.id))
			.flatMap((shift) => shift.sessionIds),
	)
	const length = original.durationMinutes ?? 60
	const next = (session: EventSessionResponse) =>
		Math.ceil(
			(minutesOf(session.localStart) + (session.durationMinutes ?? 60) + breakMinutes) / 15,
		) * 15
	const busy = (event.sessions ?? [])
		.filter(
			(session) =>
				session.dayOffset === original.dayOffset &&
				(session.id === original.id || shared.has(session.id)),
		)
		.sort(byStart)

	let start = next(original)
	for (const session of busy) {
		const begins = minutesOf(session.localStart)
		const ends = begins + (session.durationMinutes ?? 60)
		if (start < ends && begins < start + length) start = next(session)
	}
	return clockTime(Math.min(start, lastStart))
}

export const partOfDay = (localStart: string) => {
	const minutes = minutesOf(localStart)
	if (minutes < 12 * 60) return "morning"
	return minutes < 17 * 60 ? "afternoon" : "evening"
}

/** The last session on the event day stays: the event starts with it. */
export const isOnlyOneThatDay = (event: Event, session: EventSessionResponse) =>
	session.dayOffset === 0 &&
	(event.sessions ?? []).filter((item) => item.dayOffset === 0).length === 1

/** The session the event opens with. Unconfirmed ones count only when nothing else is there. */
export function openingSession(event: Event) {
	const sameDay = (event.sessions ?? []).filter((item) => item.dayOffset === 0).sort(byStart)
	return sameDay.find((session) => !session.isPending) ?? sameDay[0]
}
