import type { ApiClient } from "@/api/client-types"
import type { EventSessionsProps } from "@/components/planning/event-sessions/types"

export function useEventSessions(
	apiClient: ApiClient,
	event: EventSessionsProps["event"] | undefined,
	sessionId: string | undefined,
	onSelect: EventSessionsProps["onSelect"],
	canEdit: boolean,
): Omit<EventSessionsProps, "event"> {
	const saveSession = apiClient.saveCampusEventSession.useMutation()
	const deleteSession = apiClient.deleteCampusEventSession.useMutation()
	const confirmSession = apiClient.confirmCampusEventSession.useMutation()
	const detach = apiClient.detachCampusEventTemplate.useMutation()
	const saveShifts = apiClient.saveCampusEventShifts.useMutation()
	const acknowledgeDoors = apiClient.acknowledgeCampusEventDoorTimes.useMutation()
	const selected =
		event?.sessions?.find((item) => item.id === sessionId) ??
		event?.sessions?.find((item) => item.isPrimary)
	return {
		selected,
		onSelect,
		onDelete:
			canEdit && event
				? async (id) => {
						await deleteSession.mutateAsync({ event_id: event.id, session_id: id })
					}
				: undefined,
		onConfirm:
			canEdit && event
				? async (id) => {
						await confirmSession.mutateAsync({ event_id: event.id, session_id: id })
					}
				: undefined,
		onDetach:
			canEdit && event
				? async () => {
						await detach.mutateAsync({ event_id: event.id })
					}
				: undefined,
		onAcknowledgeDoors:
			canEdit && event
				? async () => {
						await acknowledgeDoors.mutateAsync({ event_id: event.id })
					}
				: undefined,
		onSaveShifts:
			canEdit && event
				? async (shifts) => {
						await saveShifts.mutateAsync({ event_id: event.id, shifts })
					}
				: undefined,
		onSave:
			canEdit && event
				? async (input) => {
						const result = await saveSession.mutateAsync({ ...input, event_id: event.id })
						if (input.id) return
						const created = result.sessions?.filter(
							(session) => !event.sessions?.some((existing) => existing.id === session.id),
						)
						// A concurrent addition can make the response ambiguous. Keep the current selection then.
						if (created?.length === 1) onSelect(created[0].id)
					}
				: undefined,
	}
}
