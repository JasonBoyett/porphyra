import { describe, expect, it } from "vitest"

import { datePartInTimeZone, formatDateTimeDisplay, timePartInTimeZone } from "@/lib/date-time"

describe("campus date-time conversion", () => {
	it("hydrates an instant as wall time in the campus timezone", () => {
		const instant = "2026-12-20T22:30:00.000Z"
		expect(datePartInTimeZone(new Date(instant), "America/Chicago")).toBe("2026-12-20")
		expect(timePartInTimeZone(instant, "America/Chicago")).toBe("16:30")
	})

	it("keeps event-local time primary for an in-person assignment", () => {
		const display = formatDateTimeDisplay({
			deviceTimeZone: "America/Los_Angeles",
			eventTimeZone: "America/Chicago",
			includeDate: false,
			instant: "2026-12-20T13:30:00Z",
			locale: "en-US",
		})

		expect(display.primary).toContain("7:30 AM")
		expect(display.secondary).toContain("5:30 AM")
	})

	it("reverses display priority for online attendance", () => {
		const display = formatDateTimeDisplay({
			attendanceMode: "online",
			deviceTimeZone: "America/Los_Angeles",
			eventTimeZone: "America/Chicago",
			includeDate: false,
			instant: "2026-12-20T13:30:00Z",
			locale: "en-US",
		})

		expect(display.primary).toContain("5:30 AM")
		expect(display.secondary).toContain("7:30 AM")
	})

	it("includes the date on a secondary display when conversion crosses midnight", () => {
		const display = formatDateTimeDisplay({
			deviceTimeZone: "Pacific/Kiritimati",
			eventTimeZone: "America/Los_Angeles",
			includeDate: false,
			instant: "2026-12-20T10:30:00Z",
			locale: "en-US",
		})

		expect(display.primary).toContain("2:30 AM")
		expect(display.secondary).toContain("Dec 21")
	})

	it("does not duplicate equal local times in distinct same-offset zones", () => {
		const display = formatDateTimeDisplay({
			deviceTimeZone: "America/Regina",
			eventTimeZone: "America/Chicago",
			instant: "2026-12-20T13:30:00Z",
			locale: "en-US",
		})

		expect(display.secondary).toBeNull()
		expect(display.primary).toMatch(/CST|GMT-6/)
	})
})
