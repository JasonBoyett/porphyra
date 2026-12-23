import { afterEach, expect, test, vi } from "vitest"
import { mockDatabase, resetMockDatabase } from "../../database"
import * as permissions from "../getChurchPermissions"
import { mockOperation as calendar } from "../getEventCalendar"
import { mockOperation as save } from "../saveEventOccurrence"

afterEach(() => {
	vi.restoreAllMocks()
	vi.useRealTimers()
	resetMockDatabase()
})

test("calendar dates outside the preview can be viewed, then cancelled once by a planner", async () => {
	vi.useFakeTimers({ toFake: ["Date"] })
	vi.setSystemTime(new Date("2027-01-01T12:00:00Z"))
	const series = Object.values(mockDatabase.recurringEvents)[0]
	const churchId = mockDatabase.campuses[series.campusId].churchId
	series.startDate = "2027-01-01"
	series.recurrence = { freq: "DAILY", interval: 1 }
	series.visibilityDays = 7
	const range = {
		church_id: churchId,
		range_start: "2027-01-20T00:00:00Z",
		range_end: "2027-01-20T23:59:59Z",
	}
	const access = vi.spyOn(permissions, "mockOperation")
	const snapshot = (permission: string) => ({
		churchId,
		permissions: [],
		campuses: { [series.campusId]: { permissions: [permission], teams: {} } },
	})
	access.mockResolvedValue(snapshot("events.view"))
	const viewer = await calendar(range)
	const date = viewer.openDates.find((item) => item.seriesId === series.id)!
	expect(date.urgency).toBeNull()
	expect(viewer.manageableCampusIds).toEqual([])
	const cancellation = {
		series_id: series.id,
		originalOccurrenceAt: date.startsAt,
		status: "cancelled" as const,
	}
	await expect(save(cancellation)).rejects.toThrow("Date unavailable")
	access.mockResolvedValue(snapshot("events.manage"))
	await save(cancellation)
	expect((await calendar(range)).openDates.some((item) => item.seriesId === series.id)).toBe(false)
	await expect(save(cancellation)).rejects.toThrow("Date unavailable")
})
