/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["updateCampus"] = async (input) => {
	const campus = mockDatabase.campuses[input.campus_id]
	if (!campus || campus.churchId !== input.church_id) throw new Error("Campus not found.")

	if (input.name) campus.name = input.name.trim()
	if (input.campusType) campus.campusType = input.campusType
	const { location } = campus
	if (input.addressLine1 !== undefined) location.addressLine1 = input.addressLine1 ?? ""
	if (input.addressLine2 !== undefined) location.addressLine2 = input.addressLine2 ?? undefined
	if (input.city !== undefined) location.city = input.city ?? ""
	if (input.region !== undefined) location.region = input.region ?? ""
	if (input.postalCode !== undefined) location.postalCode = input.postalCode ?? ""
	if (input.countryCode !== undefined) location.countryCode = input.countryCode ?? ""
	if (input.timeZone) location.timeZone = input.timeZone

	return {
		id: campus.id,
		name: campus.name,
		avatarUrl: `https://api.dicebear.com/10.x/landscape/svg?seed=${campus.id}`,
		campusType: campus.campusType ?? "physical",
		location: {
			addressLine1: location.addressLine1 || null,
			addressLine2: location.addressLine2 ?? null,
			city: location.city || null,
			region: location.region || null,
			postalCode: location.postalCode || null,
			countryCode: location.countryCode || null,
			timeZone: location.timeZone,
		},
		recurringServices: [],
	}
}
