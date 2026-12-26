import type { CampusEventPlanning, CampusEventPlanningTeam } from "@/api/client"
import { byStart } from "../event-sessions/layout"

export type CrewCallTime = {
	dayOffset: number
	at: string
	/** Nobody set an earlier call time, so the crew arrives as the session starts. */
	isStart: boolean
}

type Roster = CampusEventPlanning["ministries"][number]["teams"][number]

/** The same crew's rosters at each session it serves, in time order. */
export function crewRosters(event: CampusEventPlanning, team: CampusEventPlanningTeam): Roster[] {
	const covered = new Set(team.shiftSessionIds)
	const crew = event.ministries.flatMap((ministry) =>
		ministry.teams.filter(
			(other) =>
				other.teamId === team.teamId &&
				other.shiftSessionIds?.length === covered.size &&
				other.shiftSessionIds.every((id) => covered.has(id)),
		),
	)
	return [...(event.sessions ?? [])]
		.sort(byStart)
		.flatMap((session) => crew.find((other) => other.sessionId === session.id) ?? [])
}

/** The roster whose call time a crew arrives for on the day of `team`'s session. */
export function arrivalRoster(event: CampusEventPlanning, team: CampusEventPlanningTeam): Roster {
	if ((team.shiftSessionIds?.length ?? 0) < 2) return team
	const dayOf = (roster: Roster) =>
		event.sessions?.find((session) => session.id === roster.sessionId)?.dayOffset
	return crewRosters(event, team).find((other) => dayOf(other) === dayOf(team)) ?? team
}

/** When a crew arrives on each day it serves, earliest day first. */
export function crewCallTimes(
	event: CampusEventPlanning,
	team: CampusEventPlanningTeam,
): CrewCallTime[] {
	const crew = crewRosters(event, team)

	const days = new Map<number, CrewCallTime>()
	for (const session of [...(event.sessions ?? [])].sort(byStart)) {
		const roster = crew.find((other) => other.sessionId === session.id)
		if (!roster || days.has(session.dayOffset)) continue
		const at = roster.arrivesAt ?? roster.callTime ?? session.startsAt
		days.set(session.dayOffset, {
			dayOffset: session.dayOffset,
			at,
			isStart: Date.parse(at) === Date.parse(session.startsAt),
		})
	}
	return [...days.values()]
}
