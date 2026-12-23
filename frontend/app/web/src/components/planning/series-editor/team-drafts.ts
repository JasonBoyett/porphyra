import type { SeriesTeam } from "@porphyra/frontend/api/types"
import type { TeamDraft } from "./types"

/** The editable form of described teams, with roles as an ordered list. */
export const toDrafts = (teams: SeriesTeam[]): TeamDraft[] =>
	teams.map((team) => ({
		...team,
		roles: Object.entries(team.roles).map(([name, role]) => ({ name, ...role })),
	}))

export function serializeTeam(team: TeamDraft): SeriesTeam {
	const roles = Object.fromEntries(team.roles.map(({ name, ...role }) => [name.trim(), role]))
	if (Object.keys(roles).length !== team.roles.length) throw new Error("Duplicate role")
	return { ...team, roles }
}
