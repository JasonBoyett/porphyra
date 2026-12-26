import type { CampusEventPlanning, CampusEventPlanningTeam } from "@/api/client"

export const teamStart = (
	event: CampusEventPlanning,
	team: Pick<CampusEventPlanningTeam, "sessionId">,
) => event.sessions?.find((session) => session.id === team.sessionId)?.startsAt ?? event.startsAt
