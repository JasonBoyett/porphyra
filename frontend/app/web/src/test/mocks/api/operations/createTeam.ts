/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["createTeam"] = async (input) => {
	const ministry = mockDatabase.ministries[input.ministry_id]
	if (!ministry || ministry.churchId !== input.church_id) throw new Error("Ministry not found.")

	const name = input.name.trim()
	const taken = Object.values(mockDatabase.teams).some(
		(team) => team.ministryId === ministry.id && team.name.toLowerCase() === name.toLowerCase(),
	)
	if (taken) throw new Error("A team with that name already exists.")

	const id = crypto.randomUUID()
	mockDatabase.teams[id] = { id, ministryId: ministry.id, name }

	return { id, name }
}
