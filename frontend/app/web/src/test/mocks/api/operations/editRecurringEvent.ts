/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"
import { mockOperation as permissions } from "./getChurchPermissions"
import { planningResponse } from "./getCampusEventPlanning"
import { project } from "./getRecurringEvents"

const templateFields = (series: {
	title: string
	description: string
	startDate: string
	startsAt: string
	durationMinutes?: number | null
	recurrence: unknown
	teams: unknown
}) =>
	JSON.stringify([
		series.title,
		series.description,
		series.startDate,
		series.startsAt,
		series.durationMinutes ?? null,
		series.recurrence,
		series.teams,
	])

/** Saves the template and returns upcoming plans so the planner can review each. */
export const mockOperation: ApiClientTransport["editRecurringEvent"] = async (input) => {
	const existing = mockDatabase.recurringEvents[input.series_id]
	if (!existing) throw new Error("Series not found")
	const campus = mockDatabase.campuses[existing.campusId]
	const access = await permissions({ church_id: campus.churchId })
	if (!access.permissions.includes("events.manage")) throw new Error("Cannot manage this series")
	if (existing.churchSeriesId) throw new Error("Edit the church series to change this.")
	if (existing.revision !== input.expectedRevision) {
		throw new Error("This series has changed. Refresh before saving.")
	}
	const { series_id: _seriesId, expectedRevision: _expected, ...fields } = input
	const changed = templateFields(existing) !== templateFields(fields)
	mockDatabase.recurringEvents[input.series_id] = {
		...existing,
		...structuredClone(fields),
		revision: changed ? existing.revision + 1 : existing.revision,
	}
	if (!changed) return []
	return Object.values(mockDatabase.campusEvents)
		.filter(
			(event) =>
				event.recurringEventId === existing.id &&
				event.status !== "cancelled" &&
				Date.parse(event.startsAt) > Date.now(),
		)
		.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
		.map((event) => planningResponse(event.id))
}
