import { describe, expect, it } from "vitest"

import type { TeamDraft } from "../../series-editor/types"
import { changeTeams } from "../crew-setup"
import { toTemplateDraft, type TemplateDraft } from "../template-drafts"

const band = (roles: string[], changes: Partial<TeamDraft> = {}): TeamDraft => ({
	teamId: "band",
	roles: roles.map((name) => ({ name, count: 1 })),
	...changes,
})
const session = (id: string, team: TeamDraft, dayOffset = 0) => ({
	id,
	name: "Worship",
	dayOffset,
	localStart: "09:30",
	isPublic: true,
	teams: [{ ...team, roles: Object.fromEntries(team.roles.map((role) => [role.name, role])) }],
})
/** Two crews of the band, meeting at one sound check. */
const weekend = (team = band(["Keys", "Guitar"]), late = team) =>
	toTemplateDraft({
		id: "weekend",
		name: "Weekend",
		revision: 1,
		sessions: [
			session("check", team, -2),
			session("early", team),
			session("late", late),
			session("five", team),
		],
		shifts: [
			{ id: "morning", name: "Morning", sessionIndexes: [0, 1, 2], teamIds: ["band"] },
			{ id: "evening", name: "Evening", sessionIndexes: [0, 3], teamIds: ["band"] },
		],
	})
const teamAt = (draft: TemplateDraft, key: string, crew = key === "five" ? "evening" : "morning") =>
	draft.slots.find((item) => item.key === key)!.teams.find((team) => team.shiftId === crew)!
const rolesAt = (draft: TemplateDraft, key: string, crew?: string) =>
	teamAt(draft, key, crew).roles.map((role) => role.name)
const edit = (draft: TemplateDraft, key: string, change: (team: TeamDraft) => TeamDraft) =>
	changeTeams(
		draft,
		key,
		draft.slots
			.find((item) => item.key === key)!
			.teams.map((team) => (team === teamAt(draft, key) ? change(team) : team)),
	)

const addRole = (draft: TemplateDraft, key: string) =>
	edit(draft, key, (team) => ({ ...team, roles: [...team.roles, { name: "", count: 1 }] }))
/** Clear a role's name and type another, one key at a time. */
const typeName = (draft: TemplateDraft, key: string, index: number, name: string) =>
	["", ...[...name].map((_, end) => name.slice(0, end + 1))].reduce(
		(current, typed) =>
			edit(current, key, (team) => ({
				...team,
				roles: team.roles.map((role, at) => (at === index ? { ...role, name: typed } : role)),
			})),
		draft,
	)

describe("a crew's setup in a template", () => {
	it("adds a role at every session the crew serves, and to no other crew", () => {
		const draft = typeName(addRole(weekend(), "early"), "early", 2, "Acoustic")

		expect(rolesAt(draft, "late")).toEqual(["Keys", "Guitar", "Acoustic"])
		expect(rolesAt(draft, "check")).toEqual(["Keys", "Guitar", "Acoustic"])
		expect(rolesAt(draft, "check", "evening")).toEqual(["Keys", "Guitar"])
		expect(rolesAt(draft, "five")).toEqual(["Keys", "Guitar"])
	})

	it("renames and removes roles for one crew where two meet", () => {
		const renamed = typeName(weekend(), "check", 1, "Electric")
		const draft = edit(renamed, "check", (team) => ({ ...team, roles: team.roles.slice(1) }))

		expect(rolesAt(draft, "early")).toEqual(["Electric"])
		expect(rolesAt(draft, "check", "evening")).toEqual(["Keys", "Guitar"])
		expect(rolesAt(draft, "five")).toEqual(["Keys", "Guitar"])
	})

	it("tells roles apart while two names briefly match", () => {
		const draft = typeName(addRole(weekend(), "early"), "early", 2, "Guitar 2")

		for (const key of ["early", "late", "check"]) {
			expect(rolesAt(draft, key)).toEqual(["Keys", "Guitar", "Guitar 2"])
		}
	})

	it("keeps a call time to its own day", () => {
		const draft = edit(weekend(), "late", (team) => ({ ...team, callTimeOffsetMinutes: -60 }))

		expect(teamAt(draft, "early").callTimeOffsetMinutes).toBe(-60)
		expect(teamAt(draft, "check").callTimeOffsetMinutes).toBeUndefined()
	})

	it("follows a change of team template", () => {
		const full = band(["Keys", "Guitar"], { templateId: "full" })
		const draft = edit(weekend(full), "early", (team) => ({
			...team,
			...band(["Piano"], { templateId: "small" }),
		}))

		for (const key of ["late", "check"]) {
			expect(teamAt(draft, key)).toMatchObject({ templateId: "small", shiftId: "morning" })
		}
		expect(teamAt(draft, "check", "evening").templateId).toBe("full")
	})

	it("leaves a session that points at a different team template", () => {
		const draft = weekend(undefined, band(["Piano"], { templateId: "small" }))

		expect(rolesAt(addRole(draft, "early"), "late")).toEqual(["Piano"])
	})
})
