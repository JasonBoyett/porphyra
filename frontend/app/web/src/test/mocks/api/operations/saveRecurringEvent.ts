/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"
import { mockOperation as permissions } from "./getChurchPermissions"
import { project } from "./getRecurringEvents"

export const mockOperation: ApiClientTransport["saveRecurringEvent"] = async (input) => {
	const campus = mockDatabase.campuses[input.campusId]
	const access = await permissions({ church_id: campus.churchId })
	if (
		!access.permissions.includes("events.manage") ||
		(input.id && mockDatabase.recurringEvents[input.id]?.campusId !== campus.id)
	)
		throw new Error("Cannot manage this series")
	const id = input.id ?? crypto.randomUUID()
	if (input.visibilityDays < Math.max(1, input.reminderDays) || input.visibilityDays > 365) {
		throw new Error("Invalid visibility window")
	}
	if (input.severeDays && input.severeDays >= input.reminderDays) {
		throw new Error("Invalid reminder thresholds")
	}
	const series = {
		...structuredClone(input),
		id,
		hasOwnTemplate: (input.id && mockDatabase.recurringEvents[input.id]?.hasOwnTemplate) || false,
		revision: (input.id && mockDatabase.recurringEvents[input.id]?.revision) || 1,
		timeZone: campus.location.timeZone,
		upcoming: [],
		needsCustomization: false,
		urgency: null,
	}
	const result = project(series)
	mockDatabase.recurringEvents[id] = series
	return result
}
