import { describe, expect, it } from "vitest"

import { resolveSeedEventTimes, seedCallTime } from "../seed-schedule"

const sundayService = { cron: "0 10 * * SUN", durationMinutes: 75 }

describe("resolveSeedEventTimes", () => {
	it("resolves the next occurrence in campus local time", () => {
		const times = resolveSeedEventTimes(
			{ ...sundayService, occurrence: 0 },
			"America/Chicago",
			new Date("2026-12-09T12:00:00Z"),
		)

		expect(times.startsAt.toISOString()).toBe("2026-12-13T16:00:00.000Z")
		expect(times.endsAt.toISOString()).toBe("2026-12-13T17:15:00.000Z")
	})

	it("keeps the local start time across daylight saving", () => {
		const now = new Date("2026-03-04T12:00:00Z")

		const before = resolveSeedEventTimes(
			{ ...sundayService, occurrence: -1 },
			"America/Chicago",
			now,
		)
		const after = resolveSeedEventTimes(
			{ ...sundayService, occurrence: 0 },
			"America/Chicago",
			now,
		)

		expect(before.startsAt.toISOString()).toBe("2026-03-01T16:00:00.000Z")
		expect(after.startsAt.toISOString()).toBe("2026-03-08T15:00:00.000Z")
	})

	it("applies call time offsets from the start", () => {
		const times = resolveSeedEventTimes(
			sundayService,
			"America/Chicago",
			new Date("2026-12-09T12:00:00Z"),
		)

		expect(seedCallTime(times, -90)).toBe("2026-12-13T14:30:00.000Z")
		expect(seedCallTime(times, null)).toBeNull()
	})
})
