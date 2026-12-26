/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["renameMinistry"] = async (input) => {
	const ministry = mockDatabase.ministries[input.ministry_id]
	if (!ministry || ministry.churchId !== input.church_id) throw new Error("Ministry not found.")

	const name = input.name.trim()
	const taken = Object.values(mockDatabase.ministries).some(
		(other) =>
			other.id !== ministry.id &&
			other.churchId === ministry.churchId &&
			other.name.toLowerCase() === name.toLowerCase(),
	)
	if (taken) throw new Error("A ministry with that name already exists.")
	ministry.name = name

	return {
		id: ministry.id,
		name,
		schedulingLevel: ministry.schedulingLevel ?? "basic",
		teams: Object.values(mockDatabase.teams)
			.filter((team) => team.ministryId === ministry.id)
			.map((team) => ({ id: team.id, name: team.name })),
	}
}
