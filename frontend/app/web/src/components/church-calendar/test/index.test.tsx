// @vitest-environment jsdom
import type { EventCalendarResponse } from "@porphyra/frontend/api/types"
import { porphyraCatalog } from "@porphyra/frontend/localization"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TranslationProvider } from "@/localization"
import { ChurchCalendar } from ".."
import type { ChurchCalendarProps } from "../types"

declare global {
	var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, search, to }: { children: ReactNode; search?: unknown; to: string }) => (
		<a data-search={JSON.stringify(search ?? null)} href={to}>
			{children}
		</a>
	),
}))

const downtown = "019b2680-2a8d-7000-8000-00000000d001"
const churchId = "019b2680-2a8d-7000-8000-000000000001"

const planner: EventCalendarResponse = {
	manageableCampusIds: [downtown],
	planned: [
		{
			id: "event-1",
			churchId,
			churchName: "Grace Harbor",
			campusId: downtown,
			campusName: "Downtown",
			campusLocation: {
				addressLine1: null,
				addressLine2: null,
				city: null,
				countryCode: null,
				postalCode: null,
				region: null,
				timeZone: "America/Chicago",
			},
			title: "Christmas Eve",
			timeZone: "America/Chicago",
			startsAt: "2026-12-24T23:00:00Z",
			endsAt: null,
			isChurchWide: false,
			status: "published",
			isStaffed: true,
			isFullyStaffed: true,
		},
	],
	openDates: [
		{
			seriesId: "series-kids",
			campusId: downtown,
			campusName: "Downtown",
			title: "Kids ministry prep",
			timeZone: "America/Chicago",
			startsAt: "2026-12-22T00:00:00Z",
			isChurchWide: false,
			urgency: "severe",
		},
		{
			seriesId: "series-sunday",
			campusId: downtown,
			campusName: "Downtown",
			title: "Sunday worship",
			timeZone: "America/Chicago",
			startsAt: "2026-12-27T16:00:00Z",
			isChurchWide: false,
			urgency: "warning",
		},
		{
			seriesId: "series-sunday",
			campusId: downtown,
			campusName: "Downtown",
			title: "Sunday worship",
			timeZone: "America/Chicago",
			startsAt: "2027-01-03T16:00:00Z",
			isChurchWide: false,
			urgency: null,
		},
	],
}

const viewer: EventCalendarResponse = {
	...planner,
	manageableCampusIds: [],
	openDates: planner.openDates.map((date) => ({ ...date, urgency: null })),
}

let root: Root | undefined
let container: HTMLDivElement | undefined

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] })
	vi.setSystemTime(new Date(2026, 11, 22, 9, 0))
})

afterEach(() => {
	act(() => root?.unmount())
	container?.remove()
	root = undefined
	container = undefined
	vi.useRealTimers()
})

const render = (overrides: Partial<ChurchCalendarProps> = {}) => {
	const props: ChurchCalendarProps = {
		churchId,
		calendar: planner,
		isError: false,
		isLoading: false,
		month: "2026-12",
		selectedDay: null,
		onMonthChange: vi.fn(),
		onSelectDay: vi.fn(),
		...overrides,
	}
	container = document.createElement("div")
	document.body.append(container)
	root = createRoot(container)
	act(() =>
		root?.render(
			<TranslationProvider catalog={porphyraCatalog}>
				<ChurchCalendar {...props} />
			</TranslationProvider>,
		),
	)
	return props
}

const rowTitles = () =>
	[...(container?.querySelectorAll("ul > li") ?? [])].map((row) =>
		row.querySelector("span.font-medium")?.textContent?.replace(/^(Severe|Warning)/, ""),
	)
const dayCell = (day: string) => container?.querySelector(`td[data-day="${day}"]`)
const dayButton = (day: string) => dayCell(day)?.querySelector("button")

describe("ChurchCalendar", () => {
	it("lists events with alerts on top and the rest by date", () => {
		render()

		expect(rowTitles()).toEqual(["Kids ministry prep", "Sunday worship", "Christmas Eve"])
	})

	it("lists an earlier session on its own day, with links to it and to the whole event", () => {
		const event = planner.planned[0]
		const sessions = [
			{
				id: "main",
				isPending: false,
				isPublic: true,
				name: event.title,
				dayOffset: 0,
				localStart: "17:00:00",
				durationMinutes: null,
				startsAt: event.startsAt,
				endsAt: null,
			},
			{
				id: "sound-check",
				isPending: false,
				isPublic: false,
				name: "Sound check",
				dayOffset: -2,
				localStart: "19:00:00",
				durationMinutes: 60,
				startsAt: "2026-12-23T01:00:00Z",
				endsAt: "2026-12-23T02:00:00Z",
			},
		]
		render({
			calendar: { ...planner, planned: [{ ...event, sessions }] },
			selectedDay: "2026-12-22",
		})
		const links = [...(container?.querySelectorAll("li a") ?? [])]
		expect(links.map((link) => link.getAttribute("href"))).toEqual([
			"/app/planning/$churchId/events/$eventId",
			"/app/planning/$churchId/events/$eventId",
		])
		const [whole, session] = links
		expect(whole.textContent).toContain("Christmas Eve")
		expect(whole.textContent).toContain("Thu, Dec 24")
		expect(JSON.parse(whole.getAttribute("data-search") ?? "null")).toEqual({})
		expect(session.textContent).toContain("Sound check")
		expect(JSON.parse(session.getAttribute("data-search") ?? "null")).toEqual({
			session: "sound-check",
		})
	})

	it("folds a larger event's sessions in the month, and opens them on request", () => {
		const event = planner.planned[0]
		const session = {
			isPending: false,
			isPublic: true,
			dayOffset: 0,
			localStart: "17:00:00",
			durationMinutes: null,
			endsAt: null,
		}
		const sessions = [
			{ ...session, id: "five", name: "Candlelight", startsAt: "2026-12-24T23:00:00Z" },
			{ ...session, id: "seven", name: "Late candlelight", startsAt: "2026-12-25T01:00:00Z" },
		]
		render({ calendar: { ...planner, planned: [{ ...event, sessions }] } })
		const toggle = () =>
			container?.querySelector<HTMLButtonElement>('button[aria-label$="sessions of Christmas Eve"]')

		expect(rowTitles()).toEqual(["Kids ministry prep", "Sunday worship", "Christmas Eve"])
		expect(toggle()?.getAttribute("aria-expanded")).toBe("false")
		expect(container?.textContent).not.toContain("Late candlelight")

		act(() => toggle()?.click())
		expect(toggle()?.getAttribute("aria-expanded")).toBe("true")
		expect(container?.textContent).toContain("Late candlelight")

		act(() => toggle()?.click())
		expect(container?.textContent).not.toContain("Late candlelight")
	})

	it("gathers the sessions of a date with no plan yet under one way into its series", () => {
		const date = { ...planner.openDates[1], originalOccurrenceAt: "2026-12-27T16:00:00Z" }
		render({
			calendar: {
				...planner,
				openDates: [
					{ ...date, templateSessionId: "early", sessionName: "Early" },
					{
						...date,
						templateSessionId: "late",
						sessionName: "Late",
						startsAt: "2026-12-27T18:00:00Z",
					},
				],
			},
			selectedDay: "2026-12-27",
		})

		const links = [...(container?.querySelectorAll("li a") ?? [])]
		expect(links.map((link) => link.textContent)).toEqual(["View series"])
		expect(container?.textContent).toContain("Early")
		expect(container?.textContent).toContain("Late")
	})

	it("highlights today", () => {
		render()

		expect(dayCell("2026-12-22")?.getAttribute("data-today")).toBe("true")
		expect(dayCell("2026-12-23")?.getAttribute("data-today")).toBeNull()
	})

	it("highlights an event's day on the calendar while its row is hovered", () => {
		render()
		const row = [...(container?.querySelectorAll("ul > li") ?? [])].find((item) =>
			item.textContent?.includes("Christmas Eve"),
		)

		expect(dayCell("2026-12-24")?.className).not.toContain("ring-primary")
		act(() => {
			row?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
			row?.dispatchEvent(new MouseEvent("mouseenter"))
		})
		expect(dayCell("2026-12-24")?.className).toContain("ring-primary")
		act(() => {
			row?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }))
			row?.dispatchEvent(new MouseEvent("mouseleave"))
		})
		expect(dayCell("2026-12-24")?.className).not.toContain("ring-primary")
	})

	it("reports the clicked day", () => {
		const props = render()
		act(() => dayButton("2026-12-27")?.click())

		expect(props.onSelectDay).toHaveBeenLastCalledWith("2026-12-27")
	})

	it("clears the day when the selected day is clicked again", () => {
		const props = render({ selectedDay: "2026-12-27" })
		act(() => dayButton("2026-12-27")?.click())

		expect(props.onSelectDay).toHaveBeenLastCalledWith(null)
	})

	it("shows only the selected day's events, with a way back to all of them", () => {
		const props = render({ selectedDay: "2026-12-27" })

		expect(rowTitles()).toEqual(["Sunday worship"])
		expect(container?.textContent).toContain("Showing")
		act(() =>
			[...(container?.querySelectorAll("button") ?? [])]
				.find((button) => button.textContent === "Show all")
				?.click(),
		)
		expect(props.onSelectDay).toHaveBeenLastCalledWith(null)
	})

	it("says so when a selected day has no events", () => {
		render({ selectedDay: "2026-12-30" })

		expect(rowTitles()).toEqual([])
		expect(container?.textContent).toContain("No events on this day.")
	})

	it("moves between months through the callback", () => {
		const props = render()
		act(() =>
			container?.querySelector<HTMLButtonElement>('button[aria-label="Next month"]')?.click(),
		)

		expect(props.onMonthChange).toHaveBeenLastCalledWith("2027-01")
	})

	it("keeps other months out of the list", () => {
		render({ month: "2027-01" })

		expect(rowTitles()).toEqual(["Sunday worship"])
	})

	it("shows people who cannot plan the events without alerts or planning links", () => {
		render({ calendar: viewer })

		expect(container?.textContent).not.toContain("Severe")
		expect(container?.textContent).not.toContain("Warning")
		expect(container?.textContent).not.toContain("View series")
		// Without alerts the order is simply by date.
		expect(rowTitles()).toEqual(["Kids ministry prep", "Christmas Eve", "Sunday worship"])
	})

	it("sends planners to the series with the date they picked as the target", () => {
		render({ selectedDay: "2026-12-27" })
		const link = [...(container?.querySelectorAll("a") ?? [])].find(
			(anchor) => anchor.textContent === "View series",
		)

		expect(link?.getAttribute("href")).toBe("/app/planning/$churchId/events/series/$seriesId")
		expect(JSON.parse(link?.getAttribute("data-search") ?? "null")).toEqual({
			occurrence: "2026-12-27T16:00:00Z",
		})
	})

	it("gives planners a way into the series behind an open date", () => {
		render()

		expect(container?.textContent).toContain("View series")
		expect(container?.textContent).toContain("Severe")
		expect(container?.textContent).toContain("Warning")
	})
})
