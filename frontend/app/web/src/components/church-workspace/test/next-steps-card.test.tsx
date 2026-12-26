// @vitest-environment jsdom
import { porphyraCatalog } from "@porphyra/frontend/localization"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { LocalizationScope, TranslationProvider } from "@/localization"
import { NextStepsCard } from "../next-steps-card"
import type { ChurchWorkspaceActions, ChurchWorkspaceChurch } from "../types"

declare global {
	var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const campus: ChurchWorkspaceChurch["campuses"][number] = {
	id: "019b2680-2a8d-7000-8000-000000000002",
	name: "Downtown",
	avatarUrl: "https://images.test/campus.png",
	campusType: "physical",
	isPrimary: false,
	location: {
		addressLine1: "100 Main Street",
		addressLine2: null,
		city: "Austin",
		countryCode: "US",
		postalCode: null,
		region: "Texas",
		timeZone: "America/Chicago",
	},
}

const church: ChurchWorkspaceChurch = {
	id: "019b2680-2a8d-7000-8000-000000000001",
	avatarUrl: "",
	name: "City Hope Church",
	description: "",
	campuses: [campus],
	ministries: [
		{
			id: "019b2680-2a8d-7000-8000-000000000010",
			name: "Worship",
			schedulingLevel: "basic",
			teams: [{ id: "019b2680-2a8d-7000-8000-000000000011", name: "Band", memberCount: 0 }],
		},
	],
}

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
	act(() => root?.unmount())
	vi.unstubAllGlobals()
	container?.remove()
	root = undefined
	container = undefined
})

const render = (actions: ChurchWorkspaceActions) => {
	container = document.createElement("div")
	document.body.append(container)
	root = createRoot(container)
	act(() =>
		root?.render(
			<TranslationProvider catalog={porphyraCatalog}>
				<LocalizationScope name="next-steps-test">
					<NextStepsCard actions={actions} church={church} showSetup={false} />
				</LocalizationScope>
			</TranslationProvider>,
		),
	)
}

const buttonWithText = (text: string) =>
	Array.from(document.body.querySelectorAll("button")).find((button) =>
		button.textContent?.includes(text),
	)

const dialog = () => document.body.querySelector<HTMLElement>("[role='dialog']")

const setInputValue = (input: HTMLInputElement, value: string) => {
	const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
	setter?.call(input, value)
	input.dispatchEvent(new Event("input", { bubbles: true }))
}

const submit = async (form: HTMLFormElement | null | undefined) => {
	await act(async () => {
		form?.requestSubmit()
	})
}

const allActions = (): Required<ChurchWorkspaceActions> => ({
	eventCampuses: [campus],
	onCreateEvent: vi.fn(async () => {}),
	onCreateSeries: vi.fn(async () => {}),
	onCreateMinistry: vi.fn(async () => {}),
	onCreateTeam: vi.fn(async () => {}),
	onUpdateCampus: vi.fn(async () => {}),
})

describe("NextStepsCard", () => {
	it("renders steps without a permitted action as non-interactive", () => {
		render({ eventCampuses: [] })

		expect(buttonWithText("Edit location details")).toBeUndefined()
		expect(buttonWithText("Manage ministries and teams")).toBeUndefined()
		expect(buttonWithText("Plan an event")).toBeUndefined()
	})

	it("saves campus details from the location dialog", async () => {
		const actions = allActions()
		render(actions)

		act(() => buttonWithText("Edit location details")?.click())
		expect(dialog()?.textContent).toContain("Review location details")

		const city = dialog()?.querySelector<HTMLInputElement>("input[name='city']")
		expect(city?.value).toBe("Austin")
		act(() => city && setInputValue(city, "Round Rock"))
		await submit(dialog()?.querySelector("form"))

		expect(actions.onUpdateCampus).toHaveBeenCalledWith(
			campus.id,
			expect.objectContaining({
				addressLine1: "100 Main Street",
				city: "Round Rock",
				name: "Downtown",
				timeZone: "America/Chicago",
			}),
		)
		expect(dialog()).toBeNull()
	})

	it("adds ministries and teams from the ministries dialog", async () => {
		const actions = allActions()
		render(actions)

		act(() => buttonWithText("Manage ministries and teams")?.click())
		expect(dialog()?.textContent).toContain("Band")

		const teamInput = dialog()?.querySelector<HTMLInputElement>(
			`#workspace-new-team-${church.ministries[0]!.id}`,
		)
		act(() => teamInput && setInputValue(teamInput, " Vocals "))
		await submit(teamInput?.form)
		expect(actions.onCreateTeam).toHaveBeenCalledWith(church.ministries[0]!.id, "Vocals")

		const ministryInput = dialog()?.querySelector<HTMLInputElement>("#workspace-new-ministry")
		act(() => ministryInput && setInputValue(ministryInput, "Kids"))
		await submit(ministryInput?.form)
		expect(actions.onCreateMinistry).toHaveBeenCalledWith("Kids")
		expect(ministryInput?.value).toBe("")
	})

	it("shows an inline error when adding a ministry fails", async () => {
		const actions = { ...allActions(), onCreateMinistry: vi.fn(async () => Promise.reject()) }
		render(actions)

		act(() => buttonWithText("Manage ministries and teams")?.click())
		const ministryInput = dialog()?.querySelector<HTMLInputElement>("#workspace-new-ministry")
		act(() => ministryInput && setInputValue(ministryInput, "Worship"))
		await submit(ministryInput?.form)

		expect(dialog()?.textContent).toContain("Unable to add this ministry")
	})

	it("sets up a first Thursday series without creating an event draft", async () => {
		vi.stubGlobal(
			"ResizeObserver",
			class {
				observe() {}
				unobserve() {}
				disconnect() {}
			},
		)
		const actions = allActions()
		render(actions)
		act(() => buttonWithText("Set up a recurring event")?.click())
		const form = dialog()!.querySelector("form")!
		act(() => {
			setInputValue(form.querySelector<HTMLInputElement>("#series-title")!, "Elders meeting")
			setInputValue(form.querySelector<HTMLInputElement>("#series-date")!, "2040-01-05")
		})
		const select = (id: string, value: string) =>
			act(() => {
				const input = form.querySelector<HTMLSelectElement>(id)!
				input.value = value
				input.dispatchEvent(new Event("change", { bubbles: true }))
			})
		select("#frequency", "MONTHLY")
		select("#repeat-on", "position")
		await submit(form)
		expect(actions.onCreateSeries).toHaveBeenCalledWith(
			expect.objectContaining({
				title: "Elders meeting",
				recurrence: { freq: "MONTHLY", interval: 1, byday: ["1TH"] },
			}),
		)
		expect(actions.onCreateEvent).not.toHaveBeenCalled()
	})

	it("creates an event draft from the plan event dialog", async () => {
		const actions = allActions()
		render(actions)

		act(() => buttonWithText("Plan an event")?.click())
		const form = dialog()?.querySelector("form")
		const title = form?.querySelector<HTMLInputElement>("input[name='title']")
		const startsAt = form?.querySelector<HTMLInputElement>("input[name='startsAt']")
		act(() => {
			if (title) setInputValue(title, "Easter Sunday")
			setInputValue(
				form!.querySelector<HTMLInputElement>('input[name="buildingOpensAt"]')!,
				"2027-03-28T08:00",
			)
			setInputValue(
				form!.querySelector<HTMLInputElement>('input[name="publicDoorsAt"]')!,
				"2027-03-28T09:45",
			)
			if (startsAt) setInputValue(startsAt, "2027-03-28T10:00")
		})
		await submit(form)

		expect(actions.onCreateEvent).toHaveBeenCalledWith({
			campusId: campus.id,
			description: "",
			buildingOpensAt: { local: "2027-03-28T08:00" },
			publicDoorsAt: { local: "2027-03-28T09:45" },
			endsAt: null,
			startsAt: { local: "2027-03-28T10:00" },
			timeZone: "America/Chicago",
			title: "Easter Sunday",
		})
	})
})
