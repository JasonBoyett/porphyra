/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { EventCalendarResponse } from "@porphyra/frontend/api/types"
import type { ApiClientTransport } from "@/api/client-types"
import { datePartInTimeZone } from "@/lib/date-time"
import { sessionWindow } from "../event-sessions"
import { calendarRule } from "@/lib/recurrence"
import { mockDatabase } from "../database"
import { resolveMockWallClock } from "../date-time"
import { mockOperation as getCampusEvents } from "./getCampusEvents"
import { mockOperation as permissions } from "./getChurchPermissions"

const dayMs = 86_400_000

export const mockOperation: ApiClientTransport["getEventCalendar"] = async (input) => {
	const access = await permissions({ church_id: input.church_id })
	const hasPermission = (campusId: string, permission: string) =>
		access.permissions.includes(permission) ||
		access.campuses[campusId]?.permissions.includes(permission)
	const canManage = (campusId: string) => hasPermission(campusId, "events.manage")
	const start = Date.parse(input.range_start)
	const end = Date.parse(input.range_end)
	const now = Date.now()
	const campuses = Object.values(mockDatabase.campuses).filter(
		(campus) => campus.churchId === input.church_id,
	)

	const planned = (await getCampusEvents({}))
		.filter(
			(event) =>
				event.churchId === input.church_id &&
				(event.sessions ?? [event]).some(
					(session) => Date.parse(session.startsAt) >= start && Date.parse(session.startsAt) <= end,
				) &&
				(event.status === "published" || canManage(event.campusId)),
		)
		.sort((a, b) => a.startsAt.localeCompare(b.startsAt))

	const openDates = campuses
		.filter(({ id }) => canManage(id) || hasPermission(id, "events.view"))
		.flatMap((campus) =>
			Object.values(mockDatabase.recurringEvents)
				.filter((series) => series.campusId === campus.id && series.isActive)
				.flatMap((series) => {
					const template = series.sessionTemplateId
						? mockDatabase.sessionTemplates[input.church_id]?.[series.sessionTemplateId]
						: undefined
					const offsets = template?.sessions.map((slot) => slot.dayOffset) ?? [0]
					const saved = new Set(
						Object.values(mockDatabase.campusEvents)
							.filter((event) => event.recurringEventId === series.id)
							.flatMap((event) =>
								event.originalOccurrenceAt
									? [datePartInTimeZone(new Date(event.originalOccurrenceAt), series.timeZone)]
									: [],
							),
					)
					const found: EventCalendarResponse["openDates"] = []
					calendarRule(series).all((date) => {
						if (date.getTime() < start - (Math.max(...offsets) + 2) * dayMs) return true
						try {
							const instant = resolveMockWallClock(
								{ local: date.toISOString().slice(0, 19), disambiguation: "earlier" },
								series.timeZone,
							)
							const at = Date.parse(instant)
							if (at > end + (2 - Math.min(...offsets)) * dayMs) return false
							if (saved.has(date.toISOString().slice(0, 10))) return true
							const remaining = at - now
							for (const slot of template?.sessions ?? [null]) {
								const startsAt = slot
									? sessionWindow(
											{ startsAt: instant, timeZone: series.timeZone },
											{ ...slot, disambiguation: "earlier" },
										).startsAt
									: instant
								if (Date.parse(startsAt) < Math.max(start, now) || Date.parse(startsAt) > end)
									continue
								found.push({
									originalOccurrenceAt: slot ? instant : null,
									templateSessionId: slot?.id,
									sessionName: slot?.name,
									seriesId: series.id,
									campusId: campus.id,
									campusName: campus.name,
									title: series.title,
									isChurchWide: series.isChurchWide ?? false,
									timeZone: series.timeZone,
									startsAt,
									urgency:
										!canManage(campus.id) || series.reminderDays === 0
											? null
											: series.severeDays > 0 && remaining <= series.severeDays * dayMs
												? "severe"
												: remaining <= series.reminderDays * dayMs
													? "warning"
													: null,
								})
							}
						} catch {
							return true
						}
						return true
					})
					return found
				}),
		)

	return {
		manageableCampusIds: campuses.filter(({ id }) => canManage(id)).map(({ id }) => id),
		planned,
		openDates: openDates.sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
	}
}
