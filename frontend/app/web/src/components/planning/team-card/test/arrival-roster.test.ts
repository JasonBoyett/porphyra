import { describe, expect, it } from "vitest"
import type { CampusEventPlanning } from "@/api/client"
import { arrivalRoster, crewRosters } from "../crew-call-times"

// Pure input: nothing here reads the clock, so fixed dates are safe.
const session = (id: string, dayOffset: number, startsAt: string) => ({ id, dayOffset, startsAt })
const roster = (sessionId: string, shiftSessionIds: string[]) => ({
	id: `band-${sessionId}`,
	teamId: "band",
	sessionId,
	shiftSessionIds,
})
const morning = ["check", "early", "late"]
const event = {
	sessions: [
		session("late", 0, "2026-01-04T17:00:00Z"),
		session("early", 0, "2026-01-04T15:30:00Z"),
		session("five", 0, "2026-01-04T23:00:00Z"),
		session("check", -2, "2026-01-03T01:00:00Z"),
	],
	ministries: [{ teams: [...morning.map((id) => roster(id, morning)), roster("five", ["five"])] }],
} as unknown as CampusEventPlanning
const at = (id: string) =>
	event.ministries[0].teams.find((team) => team.sessionId === id) as Parameters<
		typeof arrivalRoster
	>[1]

describe("a crew's rosters", () => {
	it("follow its sessions in time order, without other crews", () => {
		expect(crewRosters(event, at("late")).map((item) => item.sessionId)).toEqual(morning)
	})

	it("arrive for the first session of the same day", () => {
		expect(arrivalRoster(event, at("late")).sessionId).toBe("early")
		expect(arrivalRoster(event, at("check")).sessionId).toBe("check")
		expect(arrivalRoster(event, at("five")).sessionId).toBe("five")
	})
})
