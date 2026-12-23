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
