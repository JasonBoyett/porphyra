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
	const selected =
		event?.sessions?.find((item) => item.id === sessionId) ??
		event?.sessions?.find((item) => item.isPrimary)
	return {
		selected,
		onSelect,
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
