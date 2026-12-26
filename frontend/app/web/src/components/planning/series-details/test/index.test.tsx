// @vitest-environment jsdom
import type { SeriesResponse } from "@porphyra/frontend/api/types"
import { porphyraCatalog } from "@porphyra/frontend/localization"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TranslationProvider } from "@/localization"
import { SeriesDetails } from ".."
import type { SeriesDetailsProps } from "../types"

declare global {
	var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

const campusId = "019b2680-2a8d-7000-8000-00000000d001"
const churchId = "019b2680-2a8d-7000-8000-000000000001"

// Nothing here reads the clock: the editor only converts this instant into the
// campus zone, so a fixed date is safe. It is 10:00 AM CST on 2031-03-02.
const occurrence = "2031-03-02T16:00:00Z"

const series: SeriesResponse = {
	id: "series-1",
	revision: 1,
	campusId,
	title: "Sunday worship",
	description: "",
	startDate: "2031-01-05",
	startsAt: "10:00:00",
	durationMinutes: null,
	recurrence: { freq: "WEEKLY", interval: 1 },
	teams: [],
	groupId: null,
	exemptUserIds: [],
	isActive: true,
	reminderDays: 7,
	severeDays: 3,
	visibilityDays: 30,
	needsCustomization: false,
	urgency: null,
	isChurchWide: false,
	hasOwnTemplate: false,
	timeZone: "America/Chicago",
	upcoming: [occurrence],
	nextVisibilityAt: null,
}

const church: NonNullable<SeriesDetailsProps["church"]> = {
	id: churchId,
	avatarUrl: "",
	name: "Grace Harbor",
	description: "",
	ministries: [],
	campuses: [
		{
			id: campusId,
			name: "Downtown",
			avatarUrl: "",
			campusType: "physical",
			isPrimary: true,
			location: {
				addressLine1: null,
				addressLine2: null,
				city: null,
				countryCode: null,
				postalCode: null,
				region: null,
				timeZone: "America/Chicago",
			},
		},
	],
}

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
	act(() => root?.unmount())
	container?.remove()
	root = undefined
	container = undefined
})

const render = (overrides: Partial<SeriesDetailsProps> = {}) => {
	const props: SeriesDetailsProps = {
		churchId,
		church,
		series,
		volunteers: [],
		events: [],
		isLoading: false,
		isError: false,
		onSaveSeries: vi.fn(),
		onEditSeries: vi.fn(),
		onSyncEvent: vi.fn(),
		onSaveOccurrence: vi.fn(),
		...overrides,
	}
	container = document.createElement("div")
	document.body.append(container)
	root = createRoot(container)
	act(() =>
		root?.render(
			<TranslationProvider catalog={porphyraCatalog}>
				<SeriesDetails {...props} />
			</TranslationProvider>,
		),
	)
	return props
}

const editorDialog = () => document.body.querySelector('[role="dialog"]')

describe("SeriesDetails target date", () => {
	it("does not open an editor when no date was asked for", () => {
		render()

		expect(editorDialog()).toBeNull()
	})

	it("opens the plan for the requested date as soon as the page opens", () => {
		render({ occurrence })

		expect(editorDialog()).not.toBeNull()
		// The editor is for one date, not the whole series, and is set to that day.
		expect(editorDialog()?.textContent).toContain("Changes apply only to this date")
		const dateInput = editorDialog()?.querySelector<HTMLInputElement>('input[type="date"]')
		expect(dateInput?.value).toBe("2031-03-02")
	})

	it("tells the route when the editor opened for that date is closed", () => {
		const onCloseOccurrence = vi.fn()
		render({ occurrence, onCloseOccurrence })

		act(() => {
			document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }))
		})

		expect(onCloseOccurrence).toHaveBeenCalledTimes(1)
	})
})

describe("SeriesDetails template removal", () => {
	const slot = { isPublic: false, dayOffset: 0, durationMinutes: null }
	const template = {
		id: "template-1",
		name: "Sunday programme",
		revision: 1,
		sessions: [
			{ ...slot, id: "worship", name: "Worship", localStart: "10:00:00" },
			{ ...slot, id: "noon", name: "Noon", localStart: "12:00:00" },
		],
	}
	// The review only formats this instant, so a fixed date is safe.
	const usage = [
		{
			sessionId: "saved-noon",
			templateSessionId: "noon",
			eventId: "event-1",
			eventTitle: "Sunday worship",
			campusName: "Downtown",
			timeZone: "America/Chicago",
			startsAt: "2031-03-02T18:00:00Z",
			hasPeople: true,
		},
	]
	const button = (label: string) =>
		[...document.body.querySelectorAll("button")].find((item) => item.textContent === label)

	it("asks before cancelling a saved session that has people scheduled", async () => {
		// jsdom lacks ResizeObserver, which the checkbox measures itself with.
		vi.stubGlobal(
			"ResizeObserver",
			class {
				observe() {}
				unobserve() {}
				disconnect() {}
			},
		)
		const onSave = vi.fn().mockResolvedValue(template)
		render({
			series: { ...series, sessionTemplateId: template.id },
			templateActions: { templates: [template], usage, onLink: vi.fn(), onSave },
		})
		act(() => button("Edit template")?.click())
		act(() =>
			[...editorDialog()!.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")]
				.find((card) => card.textContent?.includes("12:00"))
				?.click(),
		)
		act(() => button("Remove session")?.click())

		const checkbox = document.body.querySelector<HTMLButtonElement>("#remove-saved-noon")
		expect(editorDialog()?.textContent).toContain("People are scheduled")
		expect(checkbox?.getAttribute("aria-checked")).toBe("false")
		act(() => checkbox?.click())
		await act(async () => {
			editorDialog()?.querySelector("form")?.requestSubmit()
		})

		expect(onSave).toHaveBeenCalledWith(
			expect.objectContaining({
				cancelScheduledSessionIds: ["saved-noon"],
				removeSessionIds: [],
				updateUpcoming: false,
			}),
		)
	})
})

describe("SeriesDetails for a series every campus follows", () => {
	const shared = { ...series, churchSeriesId: "church-series-1" }
	const openEditor = () =>
		act(() =>
			[...document.body.querySelectorAll("button")]
				.find((item) => item.textContent === "Edit recurring event")
				?.click(),
		)
	const save = () => editorDialog()?.querySelector<HTMLButtonElement>('button[type="submit"]')

	it("cannot be changed by someone who only plans one campus", () => {
		render({ series: shared })
		openEditor()

		expect(editorDialog()?.textContent).toContain("Only church-wide planners")
		expect(save()?.disabled).toBe(true)
	})

	it("can be saved by a church-wide planner", () => {
		const { startsAt, recurrence, teams } = shared
		render({
			series: shared,
			churchWide: {
				series: [
					{
						id: "church-series-1",
						revision: 1,
						title: shared.title,
						description: "",
						startDate: shared.startDate,
						startsAt,
						recurrence,
						teams,
						isActive: true,
						reminderDays: 7,
						severeDays: 3,
						visibilityDays: 30,
					},
				],
				onSave: vi.fn(),
			},
		})
		openEditor()

		expect(save()?.disabled).toBe(false)
	})
})
