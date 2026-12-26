import type { CampusEventPlanning } from "@/api/client"
import type { SessionActions } from "../event-sessions/types"
import type { TeamGroup } from "../planning-schedule-board/types"

export type TeamRostersProps = {
	event: CampusEventPlanning
	sessions: SessionActions
	teamsByMinistry: TeamGroup[]
	/** Names of team templates, by id. */
	templateNames: Map<string, string>
	onOpenShift: (eventTeamId: string) => void
	onSchedule: (teamId: string, roleName: string, replacementRequestId?: string) => void
}

export type NoTeamsProps = Pick<TeamRostersProps, "event" | "sessions">
