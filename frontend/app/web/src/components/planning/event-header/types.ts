import type { ReactNode } from "react"

import type { CampusEventPlanning } from "@/api/client"

export type EventHeaderProps = {
	canEdit: boolean
	event: CampusEventPlanning
	events: readonly { id: string; title: string }[]
	/** More choices for the event's menu. */
	actions?: ReactNode
	onAcknowledgeDoors?: () => Promise<void>
	onEdit: () => void
	onSelectedEventChange: (eventId: string) => void
	selectedEventId: string
}
