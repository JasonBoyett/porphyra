/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["createMinistry"] = async (input) => {
	const name = input.name.trim()
	const taken = Object.values(mockDatabase.ministries).some(
		(ministry) =>
			ministry.churchId === input.church_id && ministry.name.toLowerCase() === name.toLowerCase(),
	)
	if (taken) throw new Error("A ministry with that name already exists.")

	const id = crypto.randomUUID()
	mockDatabase.ministries[id] = { id, churchId: input.church_id, name }

	return { id, name, schedulingLevel: "basic", teams: [] }
}
