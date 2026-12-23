/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["deleteMinistry"] = async (input) => {
	const ministry = mockDatabase.ministries[input.ministry_id]
	if (!ministry || ministry.churchId !== input.church_id) throw new Error("Ministry not found.")

	const inUse = Object.values(mockDatabase.teams).some((team) => team.ministryId === ministry.id)
	if (inUse) throw new Error("This ministry is still in use.")
	delete mockDatabase.ministries[ministry.id]
}
