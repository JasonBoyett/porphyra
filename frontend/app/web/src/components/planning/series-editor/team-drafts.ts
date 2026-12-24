import type { SeriesTeam } from "@porphyra/frontend/api/types"
import type { TeamDraft } from "./types"

export const rolesToDrafts = (roles: SeriesTeam["roles"]): TeamDraft["roles"] =>
	Object.entries(roles).map(([name, role]) => ({ name, ...role }))

export function serializeRoles(drafts: TeamDraft["roles"]): SeriesTeam["roles"] {
	const roles = Object.fromEntries(drafts.map(({ name, ...role }) => [name.trim(), role]))
	if (Object.keys(roles).length !== drafts.length) throw new Error("Duplicate role")
	return roles
}

/** The editable form of described teams, with roles as an ordered list. */
export const toDrafts = (teams: SeriesTeam[]): TeamDraft[] =>
	teams.map((team) => ({
		...team,
		roles: rolesToDrafts(team.roles),
	}))

export const serializeTeam = (team: TeamDraft): SeriesTeam => ({
	...team,
	roles: serializeRoles(team.roles),
})
