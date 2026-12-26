import type { SessionPlan } from "../event-sessions/layout"

export type Crew = NonNullable<SessionPlan["shifts"]>[number]

type ServingTeam = {
	teamId: string
	sessionId?: string | null
	shiftId?: string | null
	shiftSessionIds?: string[]
}

/** A team's crews that serve several sessions together. */
export function crewsOf(plan: SessionPlan, teamId: string): Crew[] {
	const shifts = plan.shifts ?? []
	const own = shifts.filter((shift) => shift.teamIds?.includes(teamId))
	// One made before teams had their own names nobody, and covers the rest.
	return own.length > 0 ? own : shifts.filter((shift) => !shift.teamIds?.length)
}

/** The crew a team's roster belongs to, or nothing when it serves one session. */
export function crewOf(plan: SessionPlan, team: ServingTeam): Crew | undefined {
	if ((team.shiftSessionIds?.length ?? 0) < 2) return undefined
	const here = crewsOf(plan, team.teamId).filter(
		(crew) => team.sessionId && crew.sessionIds.includes(team.sessionId),
	)
	return here.find((crew) => crew.id === team.shiftId) ?? here[0]
}

/** "Morning", or "Morning 2" when the team already has a crew by that name. */
export function unusedName(name: string, crews: Pick<Crew, "name">[]) {
	const taken = (candidate: string) => crews.some((crew) => crew.name === candidate)
	if (!taken(name)) return name
	let number = 2
	while (taken(`${name} ${number}`)) number += 1
	return `${name} ${number}`
}
