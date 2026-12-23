/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { getMockViewer, mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["getChurchPermissions"] = async (input) => {
	const viewer = getMockViewer()
	const membership = Object.values(mockDatabase.churchMemberships).find(
		(candidate) => candidate.churchId === input.church_id && candidate.userId === viewer.id,
	)
	if (!membership) throw new Error("Mock church membership was not found.")

	return {
		churchId: input.church_id,
		permissions:
			viewer.email === "dev@a244.tech" || membership.administrator
				? ["events.manage", "roles.manage", "schedule.manage"]
				: [],
		campuses: {},
	}
}
