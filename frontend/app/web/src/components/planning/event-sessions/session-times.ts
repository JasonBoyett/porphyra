import type { EventSessionResponse } from "@porphyra/frontend/api/types"

type Zoned = { timeZone: string }

export const sessionTime = (session: EventSessionResponse, event: Zoned, locale: string) =>
	new Intl.DateTimeFormat(locale, {
		hour: "numeric",
		minute: "2-digit",
		timeZone: event.timeZone,
	}).format(new Date(session.startsAt))

/** "Sunday, Jan 3" for the day a session is on. */
export const sessionDay = (session: EventSessionResponse, event: Zoned, locale: string) =>
	new Intl.DateTimeFormat(locale, {
		weekday: "long",
		month: "short",
		day: "numeric",
		timeZone: event.timeZone,
	}).format(new Date(session.startsAt))

/** Short enough to list several: the weekday and time, and the name when it says more. */
export function sessionLabel(
	session: EventSessionResponse,
	event: Zoned,
	locale: string,
	familiarName?: string,
) {
	const weekday = new Intl.DateTimeFormat(locale, {
		weekday: "short",
		timeZone: event.timeZone,
	}).format(new Date(session.startsAt))
	const when = `${weekday} ${sessionTime(session, event, locale)}`
	return session.name === familiarName ? when : `${when} ${session.name}`
}

export const listOf = (items: string[], locale: string) =>
	new Intl.ListFormat(locale, { type: "conjunction" }).format(items)
