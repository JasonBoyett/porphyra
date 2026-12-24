/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import type { SeriesResponse } from "@porphyra/frontend/api/types"
import { calendarRule } from "@/lib/recurrence"
import { mockDatabase } from "../database"
import { openingSlot, openingTeams } from "../session-teams"
import { resolveMockWallClock } from "../date-time"
import { mockOperation as permissions } from "./getChurchPermissions"

export function project(input: SeriesResponse): SeriesResponse {
	const template = Object.values(mockDatabase.sessionTemplates)
		.flatMap((templates) => Object.values(templates))
		.find((item) => item.id === input.sessionTemplateId)
	const series = {
		...input,
		openingTeams: openingTeams(input.teams, template && openingSlot(template).teams),
	}
	const upcoming: string[] = []
	if (!series.isActive)
		return { ...series, upcoming, nextVisibilityAt: null, needsCustomization: false, urgency: null }
	const saved = new Set(
		Object.values(mockDatabase.campusEvents)
			.filter((e) => e.recurringEventId === series.id)
			.map((e) => e.originalOccurrenceAt),
	)
	const now = Date.now()
	const windowMs = series.visibilityDays * 86_400_000
	let nextVisibilityAt: string | null = null
	calendarRule(series).all((date) => {
		if (date.getTime() < now - 86400000) return true
		try {
			const instant = resolveMockWallClock(
				{ local: date.toISOString().slice(0, 19), disambiguation: "earlier" },
				series.timeZone,
			)
			const start = Date.parse(instant)
			if (start < now || saved.has(instant)) return true
			if (start > now + windowMs) {
				nextVisibilityAt = new Date(start - windowMs).toISOString()
				return false
			}
			upcoming.push(instant)
		} catch {
			return true
		}
		return true
	})
	const needsCustomization =
		series.reminderDays > 0 &&
		upcoming.length > 0 &&
		Date.parse(upcoming[0]) <= now + series.reminderDays * 86_400_000
	const severe =
		series.severeDays > 0 && Date.parse(upcoming[0]) <= now + series.severeDays * 86_400_000
	return {
		...series,
		upcoming,
		nextVisibilityAt,
		needsCustomization,
		urgency: needsCustomization ? (severe ? "severe" : "warning") : null,
	}
}

export const mockOperation: ApiClientTransport["getRecurringEvents"] = async (input) => {
	const access = await permissions(input)
	if (!access.permissions.includes("events.manage"))
		return { series: [], volunteers: [], canManageTemplates: false }
	return {
		canManageTemplates: true,
		churchSeries: Object.values(mockDatabase.churchSeries ?? {})
			.filter((item) => item.churchId === input.church_id)
			.map(({ churchId: _church, ...item }) => item),
		templates: Object.values(mockDatabase.sessionTemplates[input.church_id] ?? {}),
		series: Object.values(mockDatabase.recurringEvents)
			.filter((s) => mockDatabase.campuses[s.campusId].churchId === input.church_id)
			.map(project),
		volunteers: Object.values(mockDatabase.teamMemberships).flatMap((m) => {
			const membership = mockDatabase.churchMemberships[m.churchMembershipId]
			return membership.churchId === input.church_id
				? [
						{
							teamId: m.teamId,
							teamMembershipId: m.id,
							name: mockDatabase.users[membership.userId].name,
							requirementsUnmet: 0,
						},
					]
				: []
		}),
	}
}
