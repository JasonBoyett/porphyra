/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { datePartInTimeZone } from "@/lib/date-time"
import { weekdays } from "@/lib/recurrence"
import { getMockViewer, mockDatabase as db } from "../database"

export const mockOperation: ApiClientTransport["createChurch"] = async (input) => {
	const userId = getMockViewer().id
	const key = `${userId}:${input.idempotencyKey}`
	if (db.onboarding[key]) return db.onboarding[key]
	if (Object.values(db.churches).some((church) => church.name === input.name))
		throw new Error("Church name is already in use")
	const churchId = crypto.randomUUID()
	db.churches[churchId] = { id: churchId, name: input.name, description: "" }
	const membershipId = crypto.randomUUID()
	db.churchMemberships[membershipId] = { id: membershipId, churchId, userId, administrator: true }
	const campuses = input.campuses.map((campus) => {
		const campusId = crypto.randomUUID()
		const address = campus.address
		const location = {
			timeZone: campus.timeZone,
			addressLine1: address?.addressLine1 ?? "",
			addressLine2: address?.addressLine2 ?? "",
			city: address?.city ?? "",
			region: address?.region ?? "",
			postalCode: address?.postalCode ?? "",
			countryCode: address?.countryCode ?? "",
		}
		db.campuses[campusId] = { id: campusId, churchId, name: campus.name, location }
		const recurringServices = (campus.recurringServices ?? []).map((service) => {
			const id = crypto.randomUUID()
			db.recurringEvents[id] = {
				id,
				campusId,
				title: service.name,
				description: "",
				startDate: datePartInTimeZone(new Date(), campus.timeZone),
				startsAt: service.startsAt,
				timeZone: campus.timeZone,
				durationMinutes: service.durationMinutes ?? null,
				recurrence: { freq: "WEEKLY", interval: 1, byday: [weekdays[service.weekday]] },
				teams: [],
				upcoming: [],
				isActive: true,
				reminderDays: 7,
				visibilityDays: 30,
				revision: 1,
				severeDays: 3,
				urgency: null,
				isChurchWide: false,
				hasOwnTemplate: false,
				needsCustomization: false,
			}
			return { ...service, id, durationMinutes: service.durationMinutes ?? null }
		})
		return {
			id: campusId,
			name: campus.name,
			avatarUrl: `https://api.dicebear.com/10.x/landscape/svg?seed=${campusId}`,
			location,
			campusType: campus.campusType,
			recurringServices,
		}
	})
	const primaryCampusId =
		input.primaryCampusIndex === null ? null : campuses[input.primaryCampusIndex ?? 0].id
	db.onboarding[key] = { id: churchId, name: input.name, campuses, primaryCampusId }
	return db.onboarding[key]
}
