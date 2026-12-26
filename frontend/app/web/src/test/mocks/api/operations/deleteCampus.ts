/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["deleteCampus"] = async (input) => {
	const campus = mockDatabase.campuses[input.campus_id]
	if (!campus || campus.churchId !== input.church_id) throw new Error("Campus not found.")

	const church = mockDatabase.churches[input.church_id]
	if (church?.primaryCampusId === campus.id) church.primaryCampusId = null
	delete mockDatabase.campuses[campus.id]
}
