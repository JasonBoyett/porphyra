import { describe, expect, it } from "vitest"

import type { CampusEventPlanning, CampusEventPlanningTeam } from "@/api/client"
import { crewCallTimes } from "../crew-call-times"

// Fixed dates are fine here: nothing under test reads the clock.
const session = (id: string, dayOffset: number, startsAt: string) => ({ id, dayOffset, startsAt })
const roster = (sessionId: string, shiftSessionIds: string[], arrivesAt: string | null) => ({
	id: `${sessionId}-${shiftSessionIds.at(-1)}`,
	teamId: "band",
	sessionId,
	shiftSessionIds,
	arrivesAt,
	callTime: null,
})

const morning = ["check", "early", "late"]
const evening = ["check", "five"]
const teams = [
	roster("check", morning, "2026-01-02T23:45:00Z"),
	roster("check", evening, "2026-01-02T23:45:00Z"),
	roster("early", morning, "2026-01-04T14:15:00Z"),
	roster("late", morning, "2026-01-04T14:15:00Z"),
	roster("five", evening, "2026-01-04T21:45:00Z"),
	roster("lunch", ["lunch"], null),
]
const event = {
	sessions: [
		session("five", 0, "2026-01-04T23:00:00Z"),
		session("check", -2, "2026-01-03T01:00:00Z"),
		session("early", 0, "2026-01-04T15:30:00Z"),
		session("late", 0, "2026-01-04T17:00:00Z"),
		session("lunch", 0, "2026-01-04T18:45:00Z"),
	],
	ministries: [{ teams }],
} as unknown as CampusEventPlanning
const timesFor = (index: number) =>
	crewCallTimes(event, teams[index] as unknown as CampusEventPlanningTeam)

describe("crew call times", () => {
	it("gives each crew its own call time on each day, whichever session is open", () => {
		const morningTimes = [
			{ dayOffset: -2, at: "2026-01-02T23:45:00Z", isStart: false },
			{ dayOffset: 0, at: "2026-01-04T14:15:00Z", isStart: false },
		]
		expect(timesFor(0)).toEqual(morningTimes)
		expect(timesFor(3)).toEqual(morningTimes)
		expect(timesFor(1).map((time) => time.at)).toEqual([
			"2026-01-02T23:45:00Z",
			"2026-01-04T21:45:00Z",
		])
	})

	it("uses the session's start when no call time is set", () => {
		expect(timesFor(5)).toEqual([{ dayOffset: 0, at: "2026-01-04T18:45:00Z", isStart: true }])
	})
})
