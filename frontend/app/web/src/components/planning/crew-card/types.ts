import type { CampusEventPlanning } from "@/api/client"
import type { PlanningTeam } from "../planning-schedule-board/types"

export type CrewCardProps = {
	event: CampusEventPlanning
	team: PlanningTeam
	onOpen: () => void
}
