/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { requireChurchAccess } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["getTeamTemplates"] = async (input) => {
	requireChurchAccess(input.church_id)
	return Object.values(mockDatabase.teamTemplates ?? {})
		.filter((template) => template.churchId === input.church_id)
		.map(({ churchId: _church, ...template }) => template)
}
