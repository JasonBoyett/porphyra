/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["setMinistrySchedulingLevel"] = async (input) => {
	const ministry = mockDatabase.ministries[input.ministry_id]
	if (!ministry) throw new Error("Ministry not found.")
	ministry.schedulingLevel = input.level

	return { ministryId: ministry.id, level: input.level }
}
