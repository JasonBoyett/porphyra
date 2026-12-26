/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { requireChurchAccess } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["saveTeamTemplate"] = async (input) => {
	requireChurchAccess(input.church_id)
	const templates = (mockDatabase.teamTemplates ??= {})
	const previous = input.id ? templates[input.id] : undefined
	if (input.id && previous?.revision !== input.expectedRevision) throw new Error("Stale template")
	if (!input.name.trim()) throw new Error("Name the template")

	const team = mockDatabase.teams[input.teamId]
	const template = {
		id: previous?.id ?? crypto.randomUUID(),
		revision: (previous?.revision ?? 0) + 1,
		teamId: team.id,
		teamName: team.name,
		ministryName: mockDatabase.ministries[team.ministryId].name,
		name: input.name.trim(),
		roles: input.roles,
		notes: input.notes ?? [],
		callTimeOffsetMinutes: input.callTimeOffsetMinutes ?? null,
		upcomingCount: previous?.upcomingCount ?? 0,
	}
	templates[template.id] = { ...template, churchId: input.church_id }
	return template
}
