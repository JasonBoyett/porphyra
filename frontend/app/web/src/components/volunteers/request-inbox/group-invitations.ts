import type { VolunteerRequestWithActions } from "@/api/client"

/** Requests sent as one invitation are shown, and answered, as one. */
export const groupInvitations = (requests: VolunteerRequestWithActions[]) => {
	const invitations = new Map<string, VolunteerRequestWithActions[]>()
	for (const request of requests) {
		const key = request.invitationGroupId ?? request.id
		invitations.set(key, [...(invitations.get(key) ?? []), request])
	}
	return [...invitations.values()].map((items) =>
		[...items].sort((a, b) => Date.parse(a.eventStartsAt) - Date.parse(b.eventStartsAt)),
	)
}
