import type { EventSessionResponse } from "@porphyra/frontend/api/types"

import type { CampusEventPlanning } from "@/api/client"
import type { SessionPlan } from "../event-sessions/layout"
import type { EventSessionsProps } from "../event-sessions/types"
import type { PlanningTeam } from "../planning-schedule-board/types"
import type { Crew } from "./crews"

export type TeamShiftProps = {
	event: CampusEventPlanning
	session: EventSessionResponse
	team: PlanningTeam
	templateName?: string
	onBack: () => void
	onSchedule: (roleName: string, replacementRequestId?: string) => void
	/** Missing when the viewer may only look. */
	onSetShift?: EventSessionsProps["onSetShift"]
}

export type CrewSessionsProps = {
	plan: SessionPlan
	teamName: string
	/** Missing until the crew serves more than the open session. */
	crew?: Pick<Crew, "sessionIds">
	/** The same team's other crews, which may meet this one at a session. */
	otherCrews: Crew[]
	/** Always served: it is where the crew was opened from. */
	openSessionId: string
	isLocked?: (session: EventSessionResponse) => boolean
	dayLabel?: (dayOffset: number) => string
	onToggle: (sessionId: string) => void
}

export type CrewNameProps = {
	/** The crew's own name, such as "Morning". */
	crew: string
	team: string
}

export type LeaveSessionProps = {
	/** Such as "Morning Band". */
	crew: string
	session: string
	/** How many people are on it, or asked to be. */
	people: number
	onClose: () => void
	onLeave: () => void
}

export type RenameCrewProps = {
	crew: Pick<Crew, "name">
	onClose: () => void
	onRename: (name: string) => Promise<void>
}
