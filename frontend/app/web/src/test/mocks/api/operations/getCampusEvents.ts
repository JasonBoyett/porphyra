/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { sessionsFor } from "../event-sessions"
import { getMockViewer, mockDatabase } from "../database"
import { planningResponse } from "./getCampusEventPlanning"

export const mockOperation: ApiClientTransport["getCampusEvents"] = async () => {
	const viewer = getMockViewer()
	const currentTime = Date.now()
	return Object.values(mockDatabase.campusEvents)
		.filter(
			(event) =>
				event.status !== "cancelled" &&
				sessionsFor(event).some(
					(session) =>
						Date.parse(session.endsAt ?? session.startsAt) +
							(session.endsAt === null ? 24 : 1) * 60 * 60 * 1000 >=
						currentTime,
				) &&
				Object.values(mockDatabase.churchMemberships).some(
					(m) => m.userId === viewer.id && m.churchId === event.churchId,
				),
		)
		.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
		.map((event) => {
			const planning = planningResponse(event.id)
			return {
				id: event.id,
				sessions: planning.sessions,
				isChurchWide: event.isChurchWide ?? false,
				recurringEventId: event.recurringEventId,
				originalOccurrenceAt: event.originalOccurrenceAt,
				seriesRevision: event.seriesRevision,
				churchId: event.churchId,
				churchName: planning.churchName,
				campusId: event.campusId,
				campusName: planning.campusName,
				campusLocation: planning.campusLocation,
				title: event.title,
				timeZone: event.timeZone,
				startsAt: event.startsAt,
				endsAt: event.endsAt,
				status: event.status,
				isStaffed: planning.isStaffed,
				isFullyStaffed: planning.isFullyStaffed,
			}
		})
}
