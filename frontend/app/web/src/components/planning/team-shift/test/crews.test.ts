import { describe, expect, it } from "vitest"

import { crewOf, crewsOf, unusedName } from "../crews"

const morning = { id: "am", name: "Morning", sessionIds: ["check", "early"], teamIds: ["band"] }
const evening = { id: "pm", name: "Evening", sessionIds: ["check", "five"], teamIds: ["band"] }
const older = { id: "all", name: "Everyone", sessionIds: ["early", "late"], teamIds: [] }
const plan = { sessions: [], shifts: [morning, evening, older], timeZone: "UTC" }

describe("crews", () => {
	it("uses a team's own crews, and older shared ones only without any", () => {
		expect(crewsOf(plan, "band")).toEqual([morning, evening])
		expect(crewsOf(plan, "toddlers")).toEqual([older])
	})

	it("tells apart two crews of one team that meet at a session", () => {
		const roster = { teamId: "band", sessionId: "check" }
		const at = (shiftId: string, shiftSessionIds: string[]) =>
			crewOf(plan, { ...roster, shiftId, shiftSessionIds })?.name

		expect(at("am", morning.sessionIds)).toBe("Morning")
		expect(at("pm", evening.sessionIds)).toBe("Evening")
	})

	it("has no crew for a team that serves one session", () => {
		const alone = { teamId: "band", sessionId: "early", shiftSessionIds: ["early"] }
		expect(crewOf(plan, alone)).toBeUndefined()
	})

	it("keeps a team's crew names apart", () => {
		expect(unusedName("Morning", [morning])).toBe("Morning 2")
		expect(unusedName("Afternoon", [morning])).toBe("Afternoon")
	})
})
