/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase as db } from "../database"
import { resolveMockWallClock } from "../date-time"
import { planningResponse } from "./getCampusEventPlanning"
import { mockOperation as invite } from "./assignCampusEventVolunteer"
import { mockOperation as getCalendar } from "./getEventCalendar"

export const mockOperation: ApiClientTransport["saveEventOccurrence"] = async (input) => {
	const series = db.recurringEvents[input.series_id]
	const churchId = db.campuses[series.campusId].churchId
	// The calendar can open dates beyond the series preview window.
	const calendar = await getCalendar({
		church_id: churchId,
		range_start: input.originalOccurrenceAt,
		range_end: input.originalOccurrenceAt,
	})
	if (
		!calendar.manageableCampusIds.includes(series.campusId) ||
		!calendar.openDates.some((date) => date.seriesId === series.id)
	)
		throw new Error("Date unavailable")
	const id = crypto.randomUUID()
	const startsAt = input.startsAt
		? resolveMockWallClock(input.startsAt, series.timeZone)
		: input.originalOccurrenceAt
	const duration =
		input.durationMinutes === undefined ? series.durationMinutes : input.durationMinutes
	const offset = (minutes: number) => new Date(Date.parse(startsAt) + 60000 * minutes).toISOString()
	const before = structuredClone(db)
	try {
		db.campusEvents[id] = {
			id,
			churchId,
			campusId: series.campusId,
			title: input.title ?? series.title,
			description: input.description ?? series.description,
			status: input.status,
			startsAt,
			endsAt: duration ? offset(duration) : null,
			timeZone: series.timeZone,
			originalOccurrenceAt: input.originalOccurrenceAt,
			recurringEventId: series.id,
			seriesRevision: series.revision,
		}
		for (const item of input.teams ?? series.teams) {
			const ministryId = db.teams[item.teamId].ministryId
			const group = `${id}:${ministryId}`
			db.campusEventMinistries[group] = { id: group, campusEventId: id, ministryId }
			const key = `${id}:${item.teamId}`
			db.campusEventTeams[key] = {
				id: key,
				teamId: item.teamId,
				campusEventMinistryId: group,
				callTime: item.callTimeOffsetMinutes == null ? null : offset(item.callTimeOffsetMinutes),
				notes: [...(item.notes ?? [])],
				roleRequirements: Object.fromEntries(
					Object.entries(item.roles).map(([name, role]) => [
						name,
						{ count: role.count, emoji: role.emoji ?? "" },
					]),
				),
			}
		}
		if (input.invitation) {
			const member = db.teamMemberships[input.invitation.teamMembershipId]
			await invite({ ...input.invitation, event_team_id: `${id}:${member.teamId}` })
		}
		return planningResponse(id)
	} catch (error) {
		Object.assign(db, before)
		throw error
	}
}
