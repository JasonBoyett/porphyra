import { describe, expect, it } from "vitest"

import {
	dayKeyOf,
	isDayKey,
	isMonthKey,
	monthKeyOf,
	monthRequestRange,
	parseDayKey,
	weekStartsOn,
} from "../days"

describe("day keys", () => {
	it("round-trips a local day", () => {
		expect(dayKeyOf(parseDayKey("2026-12-27"))).toBe("2026-12-27")
		expect(monthKeyOf(parseDayKey("2026-12-27"))).toBe("2026-12")
	})

	it("rejects values that are not real days or months", () => {
		expect(isDayKey("2026-12-27")).toBe(true)
		expect(isDayKey("2026-02-30")).toBe(false)
		expect(isDayKey("12/27/2026")).toBe(false)
		expect(isDayKey(undefined)).toBe(false)
		expect(isMonthKey("2026-12")).toBe(true)
		expect(isMonthKey("2026-13")).toBe(false)
		expect(isMonthKey("2026-1")).toBe(false)
	})
})

describe("monthRequestRange", () => {
	it("covers the month plus a week on each side, within the API limit", () => {
		const { range_start, range_end } = monthRequestRange("2026-12")
		const start = new Date(range_start)
		const end = new Date(range_end)

		expect(start.getTime()).toBeLessThanOrEqual(new Date(2026, 11, 1).getTime() - 7 * 86_400_000)
		expect(end.getTime()).toBeGreaterThanOrEqual(new Date(2026, 11, 31, 23, 59).getTime())
		expect(end.getTime() - start.getTime()).toBeLessThan(100 * 86_400_000)
	})
})

describe("weekStartsOn", () => {
	it("follows the locale and falls back to Sunday for unknown ones", () => {
		expect(weekStartsOn("en-US")).toBe(0)
		expect(weekStartsOn("de-DE")).toBe(1)
		expect(weekStartsOn("not a locale")).toBe(0)
	})
})
