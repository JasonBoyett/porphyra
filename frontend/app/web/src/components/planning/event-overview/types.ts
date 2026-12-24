import type { EventSessionResponse } from "@porphyra/frontend/api/types"

import type { CampusEventPlanning } from "@/api/client"
import type { EventHeaderProps } from "../event-header/types"
import type { SessionActions } from "../event-sessions/types"

export type EventOverviewProps = Omit<EventHeaderProps, "actions" | "onAcknowledgeDoors"> & {
	sessions: SessionActions
	onOpenSession: (sessionId: string) => void
}

export type SessionStaffingProps = {
	event: CampusEventPlanning
	session: EventSessionResponse
}
