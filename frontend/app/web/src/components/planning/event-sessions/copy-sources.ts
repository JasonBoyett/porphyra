import type { EventSessionResponse } from "@porphyra/frontend/api/types"

import { byStart } from "./layout"
import type { CopySource, EventSessionsProps, TeamOption } from "./types"

/** Other sessions whose teams this one could have too, with the teams it would gain. */
export function copySources(
	event: EventSessionsProps["event"],
	session: EventSessionResponse,
	options: TeamOption[],
): CopySource[] {
	const teams = event.ministries.flatMap((ministry) => ministry.teams)
	const here = new Set(
		teams.filter((team) => team.sessionId === session.id).map((team) => team.teamId),
	)
	const allowed = new Set(options.map((option) => option.teamId))

	return (event.sessions ?? [])
		.filter((item) => item.id !== session.id)
		.sort(byStart)
		.map((item) => ({
			session: item,
			// A session with two crews lists the same team twice.
			gained: new Map(
				teams
					.filter((team) => team.sessionId === item.id && !here.has(team.teamId))
					.map((team) => [team.teamId, team.name]),
			),
		}))
		.filter(({ gained }) => gained.size > 0 && [...gained.keys()].every((id) => allowed.has(id)))
		.map(({ session: source, gained }) => ({ session: source, teamNames: [...gained.values()] }))
}
