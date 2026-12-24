import type { TeamDraft } from "../series-editor/types"
import { tidy, type SlotDraft, type TemplateDraft } from "./template-drafts"

type Roles = TeamDraft["roles"]
type Edit = { before: TeamDraft; after: TeamDraft }

/** Change one session's teams. A crew has one setup, so its other sessions follow. */
export function changeTeams(
	draft: TemplateDraft,
	slotKey: string,
	teams: TeamDraft[],
): TemplateDraft {
	const slot = draft.slots.find((item) => item.key === slotKey)
	if (!slot) return draft

	const edits = teams.flatMap((after) => {
		const before = slot.teams.find(
			(team) => team.teamId === after.teamId && team.shiftId === after.shiftId,
		)
		return after.shiftId && before && before !== after ? [{ before, after }] : []
	})
	const follow = (target: SlotDraft): SlotDraft => ({
		...target,
		teams: target.teams.map((team) => {
			const edit = edits.find(({ after }) => after.shiftId === team.shiftId)
			return edit ? followEdit(team, edit, target.dayOffset === slot.dayOffset) : team
		}),
	})
	return tidy({
		...draft,
		slots: draft.slots.map((item) => (item === slot ? { ...slot, teams } : follow(item))),
	})
}

const linkOf = (team: TeamDraft) => team.templateId ?? null

const hasSameRoles = (left: TeamDraft, right: TeamDraft) =>
	left.roles.length === right.roles.length &&
	left.roles.every((role) =>
		right.roles.some((other) => other.name === role.name && other.count === role.count),
	)

function followEdit(team: TeamDraft, { before, after }: Edit, isSameDay: boolean): TeamDraft {
	// Another team template here means this session was set up differently on purpose.
	if (linkOf(team) !== linkOf(before)) return team
	if (linkOf(before) !== linkOf(after)) {
		return linkOf(before) !== null || hasSameRoles(team, before) ? after : team
	}
	// A crew arrives once a day, so a call time stays with its day.
	const isRetimed = isSameDay && before.callTimeOffsetMinutes !== after.callTimeOffsetMinutes
	return {
		...team,
		roles: editRoles(team.roles, before.roles, after.roles),
		...(isRetimed && { callTimeOffsetMinutes: after.callTimeOffsetMinutes }),
	}
}

/**
 * Make the same edit to another list of roles. It runs on every keystroke, when two
 * names can briefly match, so a role is found by which one of that name it is.
 */
function editRoles(roles: Roles, before: Roles, after: Roles): Roles {
	const indexIn = (list: Roles, index: number) => {
		const { name } = before[index]
		const earlier = before.slice(0, index).filter((role) => role.name === name).length
		return list.flatMap((role, at) => (role.name === name ? [at] : []))[earlier] ?? -1
	}

	if (after.length > before.length) return [...roles, ...after.slice(before.length)]
	if (after.length < before.length) {
		const removed = before.findIndex((role, index) => role !== after[index])
		const at = indexIn(roles, removed)
		return roles.filter((_, index) => index !== at)
	}
	return after.reduce((list, role, index) => {
		if (role === before[index]) return list
		const at = indexIn(list, index)
		return at < 0 ? [...list, role] : list.map((item, position) => (position === at ? role : item))
	}, roles)
}
