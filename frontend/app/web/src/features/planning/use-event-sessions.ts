import type { ApiClient } from "@/api/client-types"
import type { EventSessionsProps, SessionActions } from "@/components/planning/event-sessions/types"

type Event = EventSessionsProps["event"]

export function useEventSessions(
	apiClient: ApiClient,
	event: Event | undefined,
	sessionId: string | undefined,
	onOpen: (sessionId: string) => void,
	canEdit: boolean,
): SessionActions {
	const saveSession = apiClient.saveCampusEventSession.useMutation()
	const cloneSession = apiClient.cloneCampusEventSession.useMutation()
	const deleteSession = apiClient.deleteCampusEventSession.useMutation()
	const confirmSession = apiClient.confirmCampusEventSession.useMutation()
	const acknowledgeDoors = apiClient.acknowledgeCampusEventDoorTimes.useMutation()

	const all = event?.sessions ?? []
	// A lone session needs no choosing: it is the whole event.
	const selected = all.length === 1 ? all[0] : all.find((item) => item.id === sessionId)
	if (!canEdit || !event) return { selected }

	const event_id = event.id
	const selectAdded = (saved: Pick<Event, "sessions">) => {
		const added = saved.sessions?.filter(
			(session) => !event.sessions?.some((existing) => existing.id === session.id),
		)
		// A concurrent addition can make the response ambiguous. Stay on the current screen then.
		if (added?.length === 1) onOpen(added[0].id)
	}

	return {
		selected,
		onSave: async (input) => {
			const saved = await saveSession.mutateAsync({ ...input, event_id })
			if (!input.id) selectAdded(saved)
		},
		onClone: async (input) => selectAdded(await cloneSession.mutateAsync({ ...input, event_id })),
		onDelete: async (session_id) => {
			await deleteSession.mutateAsync({ event_id, session_id })
		},
		onConfirm: async (session_id) => {
			await confirmSession.mutateAsync({ event_id, session_id })
		},
		onAcknowledgeDoors: async () => {
			await acknowledgeDoors.mutateAsync({ event_id })
		},
	}
}
