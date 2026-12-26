/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"
import { mockOperation as permissions } from "./getChurchPermissions"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["syncRecurringEvent"] = async (input) => {
	const series = mockDatabase.recurringEvents[input.series_id]
	const event = mockDatabase.campusEvents[input.event_id]
	if (!series || !event || event.recurringEventId !== series.id) throw new Error("Not found")
	const access = await permissions({ church_id: event.churchId })
	if (!access.permissions.includes("events.manage")) throw new Error("Cannot manage this series")
	if (
		event.status === "cancelled" ||
		Date.parse(event.startsAt) <= Date.now() ||
		series.revision !== input.expectedRevision
	) {
		throw new Error("This event cannot be synchronized.")
	}
	if (event.seriesRevision !== series.revision) {
		event.title = series.title
		event.description = series.description
		if (series.durationMinutes) {
			event.endsAt = new Date(
				Date.parse(event.startsAt) + series.durationMinutes * 60_000,
			).toISOString()
		}
		event.seriesRevision = series.revision
	}
	return planningResponse(event.id)
}
