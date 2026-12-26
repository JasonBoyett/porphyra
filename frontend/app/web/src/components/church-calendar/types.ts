import type { EventCalendarResponse } from "@porphyra/frontend/api/types"
import type { ReactNode } from "react"

export type CalendarUrgency = "warning" | "severe"

type CalendarEntryBase = {
	key: string
	title: string
	campusName: string
	timeZone: string
	startsAt: string
	/** One gathering for the whole church; `campusName` is where it is held. */
	isChurchWide: boolean
	/** Shared by every session of one larger event. Unset when it is the only one. */
	groupKey?: string
	/** The calendar day this entry falls on in its own campus time zone. */
	dayKey: string
}

/** An event that already has a plan, draft or published. */
export type PlannedCalendarEntry = CalendarEntryBase & {
	kind: "planned"
	eventId: string
	sessionId?: string
	sessionName?: string
	anchorStartsAt?: string
	isPending: boolean
	status: EventCalendarResponse["planned"][number]["status"]
	isFullyStaffed: boolean
}

/** A date a recurring series expects that has no plan yet. */
export type OpenCalendarEntry = CalendarEntryBase & {
	kind: "open"
	seriesId: string
	originalOccurrenceAt?: string
	sessionName?: string
	anchorStartsAt?: string
	/** Only set for people who can plan the campus. */
	urgency: CalendarUrgency | null
	canManage: boolean
}

export type CalendarEntry = PlannedCalendarEntry | OpenCalendarEntry

/** The listed sessions of one larger event, earliest first. */
export type CalendarEntryGroup = { key: string; sessions: CalendarEntry[] }

/** What a calendar day shows as a dot, most pressing first. */
export type CalendarDayMarker = "severe" | "warning" | "planned" | "open"

export type ChurchCalendarProps = {
	churchId: string
	calendar?: EventCalendarResponse
	isLoading: boolean
	isError: boolean
	/** The displayed month as `YYYY-MM`. */
	month: string
	/** The selected day as `YYYY-MM-DD`, or null to show the whole month. */
	selectedDay: string | null
	onMonthChange: (month: string) => void
	onSelectDay: (day: string | null) => void
}

export type CalendarEventRowProps = {
	churchId: string
	entry: CalendarEntry
	onHoverDay: (dayKey: string | null) => void
}

export type CalendarEventGroupProps = {
	churchId: string
	/** At least one, earliest first. */
	sessions: CalendarEntry[]
	defaultOpen: boolean
	onHoverDay: (dayKey: string | null) => void
}

export type CalendarSessionRowProps = CalendarEventRowProps

export type PlannedEventLinkProps = {
	churchId: string
	entry: PlannedCalendarEntry
	/** The session to open. Without it, the whole event opens. */
	sessionId?: string
	className?: string
	children: ReactNode
}

export type CalendarEventListProps = {
	churchId: string
	entries: CalendarEntry[]
	hasSelectedDay: boolean
	isError: boolean
	isLoading: boolean
	onHoverDay: (dayKey: string | null) => void
}

export type CalendarUrgencyBadgeProps = {
	urgency: CalendarUrgency
}
