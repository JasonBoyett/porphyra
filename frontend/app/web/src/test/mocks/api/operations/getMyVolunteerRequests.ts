/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"

import { getMockViewer, mockDatabase } from "../database"

export const mockOperation: ApiClientTransport["getMyVolunteerRequests"] = async (input) => {
	const viewer = getMockViewer()
	return Object.values(mockDatabase.volunteerRequests)
		.filter((request) => {
			const membership = mockDatabase.teamMemberships[request.teamMembershipId]
			const eventTeam = mockDatabase.campusEventTeams[request.campusEventTeamId]
			const eventMinistry =
				eventTeam && mockDatabase.campusEventMinistries[eventTeam.campusEventMinistryId]
			const event = eventMinistry && mockDatabase.campusEvents[eventMinistry.campusEventId]
			return (
				mockDatabase.churchMemberships[membership?.churchMembershipId]?.userId === viewer.id &&
				event?.status === "published" &&
				(input?.include_resolved || request.status === "pending")
			)
		})
		.map((request) => {
			const membership = mockDatabase.teamMemberships[request.teamMembershipId]
			const eventTeam = mockDatabase.campusEventTeams[request.campusEventTeamId]
			const eventMinistry = mockDatabase.campusEventMinistries[eventTeam.campusEventMinistryId]
			const event = mockDatabase.campusEvents[eventMinistry.campusEventId]
			const campus = mockDatabase.campuses[event.campusId]
			const user =
				membership &&
				mockDatabase.users[mockDatabase.churchMemberships[membership.churchMembershipId]?.userId]
			if (!user) throw new Error(`Volunteer request "${request.id}" has no user.`)
			return {
				...request,
				userId: user.id,
				name: user.name,
				email: user.email,
				avatarUrl: "",
				churchName: mockDatabase.churches[event.churchId].name,
				campusName: campus.name,
				eventTitle: event.title,
				eventStartsAt:
					event.sessions?.find((item) => item.id === eventTeam.sessionId)?.startsAt ??
					event.startsAt,
				callTime: eventTeam.callTime,
				timeZone: event.timeZone,
			}
		})
}
