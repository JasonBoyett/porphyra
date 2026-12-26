/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { requireChurchAccess } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["deleteTeamTemplate"] = async (input) => {
	requireChurchAccess(input.church_id)
	if (!mockDatabase.teamTemplates?.[input.template_id]) throw new Error("Template unavailable")
	delete mockDatabase.teamTemplates[input.template_id]
	for (const team of Object.values(mockDatabase.campusEventTeams))
		if (team.teamTemplateId === input.template_id) team.teamTemplateId = null
}
