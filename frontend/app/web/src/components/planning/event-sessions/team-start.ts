import type { CampusEventPlanning, CampusEventPlanningTeam } from "@/api/client"

export const teamStart = (event: CampusEventPlanning, team: CampusEventPlanningTeam) =>
	event.sessions?.find((session) => session.id === team.sessionId)?.startsAt ?? event.startsAt
