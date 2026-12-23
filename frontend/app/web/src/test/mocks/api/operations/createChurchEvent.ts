/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { resolveMockWallClock } from "../date-time"
import { requireChurchAccess } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["createChurchEvent"] = async (input) => {
	requireChurchAccess(input.churchId)
	// Church events currently have no shared mock-database relation or read operation.
	// The response mirrors the server's newly-created event representation.
	return {
		id: `church-event:${crypto.randomUUID()}`,
		churchId: input.churchId,
		title: input.title,
		description: input.description,
		timeZone: input.timeZone,
		startsAt: resolveMockWallClock(input.startsAt, input.timeZone),
		endsAt: input.endsAt ? resolveMockWallClock(input.endsAt, input.timeZone) : null,
		buildingOpensAt: input.buildingOpensAt
			? resolveMockWallClock(input.buildingOpensAt, input.timeZone)
			: null,
		publicDoorsAt: input.publicDoorsAt
			? resolveMockWallClock(input.publicDoorsAt, input.timeZone)
			: null,
		status: "published",
		isStaffed: false,
		isFullyStaffed: true,
		hasOwnShifts: false,
		doorsMoved: false,
		teamsNeedingConfirmation: [],
	}
}
