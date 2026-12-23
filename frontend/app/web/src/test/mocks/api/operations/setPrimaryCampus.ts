/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["setPrimaryCampus"] = async (input) => {
	const church = mockDatabase.churches[input.church_id]
	if (!church) throw new Error("Church not found.")
	church.primaryCampusId = input.primaryCampusId ?? null

	return {
		id: church.id,
		name: church.name,
		primaryCampusId: church.primaryCampusId,
		campuses: [],
	}
}
