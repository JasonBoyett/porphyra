import type { CampusEventPlanning } from "../../../api/client"
import type { PlanningTeam } from "../planning-schedule-board/types"
import type { CrewCallTime } from "./crew-call-times"

export type TeamCardProps = {
	event: CampusEventPlanning
	onSchedule: (roleName: string, replacementRequestId?: string) => void
	/** Offered when there are other sessions this team's crew could serve. */
	onOpenShift?: () => void
	team: PlanningTeam
	templateName?: string
}

export type TeamArrivalProps = {
	event: CampusEventPlanning
	team: PlanningTeam
}

export type DailyCallTimesProps = {
	callTimes: CrewCallTime[]
	timeZone: string
	/** The day of the session on screen, as an offset from the event date. */
	viewedDay?: number
}
