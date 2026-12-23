import type { EventCalendarResponse } from "@porphyra/frontend/api/types"
import { describe, expect, it } from "vitest"

import { buildEntries, markersByDay } from "../build-entries"

const downtown = "019b2680-2a8d-7000-8000-00000000d001"
const eastside = "019b2680-2a8d-7000-8000-00000000e001"

const location = {
	addressLine1: null,
	addressLine2: null,
	city: null,
	countryCode: null,
	postalCode: null,
	region: null,
	timeZone: "America/Chicago",
}

const planned = (
	overrides: Partial<EventCalendarResponse["planned"][number]>,
): EventCalendarResponse["planned"][number] => ({
	id: "event-1",
	churchId: "church-1",
	churchName: "Grace Harbor",
	campusId: downtown,
	campusName: "Downtown",
	campusLocation: location,
	title: "Christmas Eve",
	timeZone: "America/Chicago",
	startsAt: "2026-12-24T23:00:00Z",
	endsAt: null,
	isChurchWide: false,
	status: "published",
	isStaffed: true,
	isFullyStaffed: true,
	...overrides,
})

const open = (
	overrides: Partial<EventCalendarResponse["openDates"][number]>,
): EventCalendarResponse["openDates"][number] => ({
	seriesId: "series-1",
	campusId: downtown,
	campusName: "Downtown",
	title: "Sunday service",
	timeZone: "America/Chicago",
	startsAt: "2026-12-27T16:00:00Z",
	isChurchWide: false,
	urgency: null,
	...overrides,
})

const calendar = (overrides: Partial<EventCalendarResponse>): EventCalendarResponse => ({
	manageableCampusIds: [downtown],
	planned: [],
	openDates: [],
	...overrides,
})

// buildEntries takes `now` as input, so the fixed dates here never go stale.
const now = Date.parse("2026-12-20T12:00:00Z")

describe("buildEntries", () => {
	it("drops a session that was never confirmed once its day arrives", () => {
		const session = {
			isPrimary: true,
			isPublic: false,
			isPending: false,
			dayOffset: 0,
			localStart: "17:00:00",
			durationMinutes: null,
			endsAt: null,
		}
		const sessions = [
			{ ...session, id: "main", name: "Christmas Eve", startsAt: "2026-12-24T23:00:00Z" },
			{
				...session,
				id: "noon",
				name: "Noon",
				isPrimary: false,
				isPending: true,
				confirmBefore: "2026-12-24T06:00:00Z",
				startsAt: "2026-12-24T18:00:00Z",
			},
		]
		const at = (instant: string) =>
			buildEntries(calendar({ planned: [planned({ sessions })] }), Date.parse(instant)).map(
				(entry) => entry.kind === "planned" && [entry.sessionId, entry.isPending],
			)

		expect(at("2026-12-23T12:00:00Z")).toContainEqual(["noon", true])
		expect(at("2026-12-24T06:00:00Z")).toEqual([["main", false]])
	})

	it("lists severe alerts first, then warnings, then everything else by date", () => {
		const entries = buildEntries(
			calendar({
				planned: [planned({ startsAt: "2026-12-23T18:00:00Z" })],
				openDates: [
					open({ seriesId: "plain", startsAt: "2026-12-26T16:00:00Z" }),
					open({ seriesId: "warn", urgency: "warning", startsAt: "2026-12-27T16:00:00Z" }),
					open({ seriesId: "severe", urgency: "severe", startsAt: "2026-12-29T16:00:00Z" }),
				],
			}),
			now,
		)

		expect(
			entries.map((entry) => (entry.kind === "open" ? entry.seriesId : entry.eventId)),
		).toEqual(["severe", "warn", "event-1", "plain"])
	})

	it("places each entry on the day it has in its own campus time zone", () => {
		const entries = buildEntries(
			calendar({
				planned: [
					// 9:30 PM in Chicago is already the next day in UTC.
					planned({ id: "late", startsAt: "2026-12-28T03:30:00Z" }),
					planned({
						id: "toronto",
						startsAt: "2026-12-28T03:30:00Z",
						timeZone: "America/Toronto",
					}),
				],
			}),
			now,
		)
		const dayOf = (id: string) =>
			entries.find((entry) => entry.kind === "planned" && entry.eventId === id)?.dayKey

		expect(dayOf("late")).toBe("2026-12-27")
		expect(dayOf("toronto")).toBe("2026-12-27")
	})

	it("only lets people who manage a campus act on its open dates", () => {
		const entries = buildEntries(
			calendar({
				manageableCampusIds: [downtown],
				openDates: [
					open({ seriesId: "mine" }),
					open({ seriesId: "theirs", campusId: eastside, campusName: "Eastside" }),
				],
			}),
			now,
		)
		const canManage = (seriesId: string) =>
			entries.find((entry) => entry.kind === "open" && entry.seriesId === seriesId)

		expect(canManage("mine")).toMatchObject({ canManage: true })
		expect(canManage("theirs")).toMatchObject({ canManage: false })
	})
})

describe("markersByDay", () => {
	it("marks each day with its most pressing entry", () => {
		const markers = markersByDay(
			buildEntries(
				calendar({
					planned: [planned({ startsAt: "2026-12-27T20:00:00Z" })],
					openDates: [
						open({ seriesId: "a", urgency: "warning", startsAt: "2026-12-27T16:00:00Z" }),
						open({ seriesId: "b", startsAt: "2026-12-28T16:00:00Z" }),
						open({ seriesId: "c", urgency: "severe", startsAt: "2026-12-29T16:00:00Z" }),
					],
				}),
				now,
			),
		)

		expect(markers.get("2026-12-27")).toBe("warning")
		expect(markers.get("2026-12-28")).toBe("open")
		expect(markers.get("2026-12-29")).toBe("severe")
		expect(markers.get("2026-12-30")).toBeUndefined()
	})

	it("marks a day with only planned events as planned", () => {
		const markers = markersByDay(
			buildEntries(calendar({ planned: [planned({ startsAt: "2026-12-24T23:00:00Z" })] }), now),
		)

		expect(markers.get("2026-12-24")).toBe("planned")
	})
})
