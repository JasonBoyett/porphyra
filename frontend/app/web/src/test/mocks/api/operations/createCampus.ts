/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { followChurchSeries } from "../church-series"
import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["createCampus"] = async (input) => {
	const taken = Object.values(mockDatabase.campuses).some(
		(campus) =>
			campus.churchId === input.church_id &&
			campus.name.toLowerCase() === input.name.trim().toLowerCase(),
	)
	if (taken) throw new Error("A campus with that name already exists.")

	const id = crypto.randomUUID()
	const address = input.address
	mockDatabase.campuses[id] = {
		id,
		churchId: input.church_id,
		name: input.name.trim(),
		campusType: input.campusType,
		location: {
			addressLine1: address?.addressLine1 ?? "",
			addressLine2: address?.addressLine2 ?? undefined,
			city: address?.city ?? "",
			region: address?.region ?? "",
			postalCode: address?.postalCode ?? "",
			countryCode: address?.countryCode ?? "",
			timeZone: input.timeZone,
		},
	}
	const church = mockDatabase.churches[input.church_id]
	if (church && !church.primaryCampusId) church.primaryCampusId = id
	const campus = mockDatabase.campuses[id]
	for (const { churchId, ...series } of Object.values(mockDatabase.churchSeries ?? {}))
		if (churchId === input.church_id) followChurchSeries(series, id)

	return {
		id,
		name: campus.name,
		avatarUrl: `https://api.dicebear.com/10.x/landscape/svg?seed=${id}`,
		campusType: input.campusType,
		location: {
			addressLine1: address?.addressLine1 ?? null,
			addressLine2: address?.addressLine2 ?? null,
			city: address?.city ?? null,
			region: address?.region ?? null,
			postalCode: address?.postalCode ?? null,
			countryCode: address?.countryCode ?? null,
			timeZone: input.timeZone,
		},
		recurringServices: [],
	}
}
