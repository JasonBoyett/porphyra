import { describe, expect, it } from "vitest"
import type { SessionTemplateDetails } from "@porphyra/frontend/api/types"
import {
	asPlan,
	cloneSlot,
	serializeTemplate,
	tidy,
	toggleCrewSession,
	toTemplateDraft,
} from "../template-drafts"

const names = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" }
const team = (teamId: string) => ({ teamId, roles: {} })
const slot = (id: string, localStart: string, teamIds: string[], dayOffset = 0) => ({
	id,
	name: "Worship",
	localStart,
	dayOffset,
	durationMinutes: 60,
	isPublic: true,
	teams: teamIds.map(team),
})
const template = {
	id: "template",
	name: "Weekend",
	revision: 3,
	sessions: [
		slot("check", "19:00:00", ["band"], -2),
		slot("early", "09:30:00", ["band", "kids"]),
		slot("five", "17:00:00", ["kids"]),
	],
	shifts: [{ id: "am", name: "Morning", sessionIndexes: [0, 1], teamIds: ["band"] }],
} as SessionTemplateDetails
const shiftsOf = (draft: ReturnType<typeof toTemplateDraft>) =>
	serializeTemplate(draft, template).shifts ?? []

describe("template drafts", () => {
	it("keeps saved sessions and crews as they were when nothing changes", () => {
		const saved = serializeTemplate(toTemplateDraft(template), template)

		expect(saved.expectedRevision).toBe(3)
		expect(saved.sessions).toMatchObject(template.sessions)
		expect(saved.shifts).toEqual(template.shifts)
	})

	it("places sessions on their own days, in time order", () => {
		const starts = asPlan(toTemplateDraft(template)).sessions?.map((item) => item.startsAt) ?? []
		expect([...starts].sort()).toEqual(starts)
	})

	it("gives each team its own copy of a crew saved for several", () => {
		const shared = {
			...template,
			shifts: [{ id: "all", name: "Day", sessionIndexes: [1, 2], teamIds: [] }],
		} as SessionTemplateDetails

		// The band serves just one of the two, so it has no crew there.
		expect(shiftsOf(toTemplateDraft(shared))).toEqual([
			{ id: expect.any(String), name: "Day", sessionIndexes: [1, 2], teamIds: ["kids"] },
		])
	})

	it("clones a session with the same people in every team", () => {
		const { draft, key } = cloneSlot(toTemplateDraft(template), "early", names)

		expect(draft.slots.find((item) => item.key === key)?.localStart).toBe("10:45")
		expect(shiftsOf(draft)).toEqual([
			{ id: "am", name: "Morning", sessionIndexes: [0, 1, 3], teamIds: ["band"] },
			{ id: expect.any(String), name: "Morning", sessionIndexes: [1, 3], teamIds: ["kids"] },
		])
	})

	it("changes one team's crew, adding the team where it is missing", () => {
		const draft = toTemplateDraft(template)
		const [playing] = draft.slots[1].teams
		expect(playing.shiftId).toBe("am")
		const band = { openKey: "early", team: playing }
		const longer = toggleCrewSession(draft, { ...band, toggled: "five" }, names)

		expect(shiftsOf(longer)[0].sessionIndexes).toEqual([0, 1, 2])
		expect(longer.slots[2].teams.map((item) => item.teamId)).toEqual(["kids", "band"])

		const shorter = toggleCrewSession(draft, { ...band, toggled: "check" }, names)
		// One session alone is not a crew, and the band still plays the sound check.
		expect(shorter.crews).toEqual([])
		expect(shorter.slots[0].teams).toHaveLength(1)
	})

	it("starts a crew for a team that served alone", () => {
		const draft = toTemplateDraft(template)
		const kids = { openKey: "five", team: draft.slots[2].teams[0], toggled: "early" }
		const [, started] = shiftsOf(toggleCrewSession(draft, kids, names))

		expect(started).toMatchObject({ name: "Evening", sessionIndexes: [1, 2], teamIds: ["kids"] })
	})

	it("lists two crews that meet as separate teams, and saves them apart once they differ", () => {
		const shared = {
			...template,
			sessions: [
				slot("check", "19:00:00", ["band"], -2),
				slot("early", "09:30:00", ["band"]),
				slot("five", "17:00:00", ["band"]),
			],
			shifts: [
				{ id: "am", name: "Morning", sessionIndexes: [0, 1], teamIds: ["band"] },
				{ id: "pm", name: "Evening", sessionIndexes: [0, 2], teamIds: ["band"] },
			],
		} as SessionTemplateDetails
		const draft = toTemplateDraft(shared)

		expect(draft.slots[0].teams.map((item) => item.shiftId)).toEqual(["am", "pm"])
		// Alike, they are still saved as one, so an untouched template does not change.
		expect(serializeTemplate(draft, shared).sessions[0].teams).toHaveLength(1)

		draft.slots[0].teams[1].roles = [{ name: "Drums", count: 1 }]
		const saved = serializeTemplate(draft, shared)
		expect(saved.sessions[0].teams?.map((item) => item.shiftId)).toEqual(["am", "pm"])
		expect(toTemplateDraft({ ...shared, ...saved } as SessionTemplateDetails)).toEqual(draft)
	})

	it("adds a second crew beside the first where both now serve", () => {
		const draft = toTemplateDraft(template)
		const [player] = draft.slots[0].teams
		const five = { ...draft.slots[2], teams: [{ ...player, shiftId: null }] }
		const start = tidy({ ...draft, slots: [draft.slots[0], draft.slots[1], five] })
		const next = toggleCrewSession(
			start,
			{ openKey: "five", team: start.slots[2].teams[0], toggled: "check" },
			names,
		)

		expect(next.crews.map((crew) => crew.name)).toEqual(["Morning", "Evening"])
		expect(next.slots[0].teams.map((item) => item.shiftId)).toEqual(
			next.crews.map((crew) => crew.id),
		)
	})

	it("drops a crew when its team leaves", () => {
		const draft = toTemplateDraft(template)
		const slots = draft.slots.map((item) => (item.key === "check" ? { ...item, teams: [] } : item))
		expect(tidy({ ...draft, slots }).crews).toEqual([])
	})
})
