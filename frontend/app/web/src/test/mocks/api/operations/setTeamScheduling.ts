/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["setTeamScheduling"] = async (input) => {
	const team = mockDatabase.teams[input.team_id]
	const ministry = team && mockDatabase.ministries[team.ministryId]
	if (!team || ministry?.churchId !== input.church_id) throw new Error("Team not found.")
	team.schedulingUnit = input.schedulingUnit

	return { schedulingUnit: input.schedulingUnit }
}
