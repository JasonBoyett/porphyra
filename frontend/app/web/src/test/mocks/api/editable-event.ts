import { mockDatabase } from "./database"
import { mockOperation as permissions } from "./operations/getChurchPermissions"

/** The event, if the viewer may change its sessions. */
export async function editableEvent(eventId: string) {
	const event = mockDatabase.campusEvents[eventId]
	if (!event || event.status === "cancelled") throw new Error("Event unavailable")
	const access = await permissions({ church_id: event.churchId })
	if (
		!access.permissions.includes("events.manage") &&
		!access.campuses[event.campusId]?.permissions.includes("events.manage")
	)
		throw new Error("Cannot manage sessions")
	return event
}
