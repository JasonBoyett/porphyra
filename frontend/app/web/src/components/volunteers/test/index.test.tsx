// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ScheduleFilters } from "../schedule-filters"
import { RequestInbox } from "../request-inbox"
import { UpcomingAssignments } from "../upcoming-assignments"
import type { VolunteerRequestWithActions } from "@/api/client"
import { TranslationProvider } from "@/localization"
import { assertNoLocalizationLeaks } from "@/test/helpers"
import { porphyraCatalog } from "@porphyra/frontend/localization"

let container: HTMLDivElement | undefined
let root: Root | undefined

const render = (component: React.ReactNode) => {
	container = document.createElement("div")
	document.body.append(container)
	root = createRoot(container)
	act(() => {
		root?.render(
			<TranslationProvider catalog={porphyraCatalog} localizationTest>
				{component}
			</TranslationProvider>,
		)
	})
	return container
}

afterEach(() => {
	if (container !== undefined) assertNoLocalizationLeaks(container)
	act(() => root?.unmount())
	container?.remove()
	container = undefined
	root = undefined
})

describe("volunteer schedule components", () => {
	it("offers campus and ministry filters and reports the selected values", () => {
		const onCampusChange = vi.fn()
		const onMinistryChange = vi.fn()
		const rendered = render(
			<ScheduleFilters
				campusId="all-campuses"
				campuses={[{ id: "downtown", label: "Downtown" }]}
				ministry="all-ministries"
				ministries={["Music"]}
				onCampusChange={onCampusChange}
				onMinistryChange={onMinistryChange}
			/>,
		)

		const [campus, ministry] = rendered.querySelectorAll<HTMLSelectElement>("select")
		campus.value = "downtown"
		campus.dispatchEvent(new Event("change", { bubbles: true }))
		ministry.value = "Music"
		ministry.dispatchEvent(new Event("change", { bubbles: true }))

		expect(campus.textContent).toContain("All campuses")
		expect(ministry.textContent).toContain("All my ministries")
		expect(onCampusChange).toHaveBeenCalledWith("downtown")
		expect(onMinistryChange).toHaveBeenCalledWith("Music")
	})

	it("shows the upcoming assignment empty state", () => {
		const rendered = render(<UpcomingAssignments assignments={[]} />)

		expect(rendered.textContent).toContain("0 assignments")
		expect(rendered.textContent).toContain("Nothing scheduled here")
		expect(rendered.textContent).toContain("Try another campus or one of your ministries.")
	})

	it("renders assignment data as computed text", () => {
		const rendered = render(
			<UpcomingAssignments
				assignments={[
					{
						campusId: "downtown",
						callTime: "9:30 AM",
						eventName: "Sunday Worship Service",
						eventStartsAt: "2026-11-15T16:00:00Z",
						eventStartTime: "10:00 AM",
						id: "assignment-1",
						location: "Downtown",
						mapUrl: "https://example.com/map",
						ministry: "Music",
						note: "Bring your music stand.",
						roleName: "Keys",
						team: "Band",
						timeZone: "America/Chicago",
					},
				]}
			/>,
		)

		expect(rendered.textContent).toContain("Sunday Worship Service")
		expect(rendered.textContent).toContain("Nov")
		expect(rendered.textContent).toContain("15")
		expect(rendered.textContent).toContain("Bring your music stand.")
	})

	it("shows a call-time date only when it differs from the event date", () => {
		const request = {
			accept: vi.fn(),
			avatarUrl: "",
			callTime: "2026-12-03T18:30:00Z",
			campusEventTeamId: "event-team-1",
			campusName: "Downtown",
			churchName: "Grace Harbor Church",
			decline: vi.fn(),
			email: "volunteer@example.com",
			eventStartsAt: "2026-12-03T20:00:00Z",
			eventTitle: "Youth Nite",
			id: "request-1",
			name: "Volunteer",
			replacingId: null,
			roleEmoji: "🎸",
			roleName: "Electric Guitar",
			status: "pending",
			teamMembershipId: "membership-1",
			timeZone: "UTC",
			userId: "user-1",
		} as VolunteerRequestWithActions
		const rendered = render(
			<RequestInbox
				requests={[
					request,
					{
						...request,
						callTime: "2026-12-02T23:30:00Z",
						id: "request-2",
					},
				]}
			/>,
		)
		const badges = rendered.querySelectorAll('[data-slot="badge"]')

		expect(badges[0].textContent).not.toContain("Dec 3")
		expect(badges[1].textContent).toContain("Dec 2")
	})

	it("shows a whole-shift invitation once and answers it once", () => {
		const shared = {
			callTime: "2026-12-03T18:30:00Z",
			campusName: "Downtown",
			churchName: "Grace Harbor Church",
			eventTitle: "Weekend",
			invitationGroupId: "group-1",
			roleEmoji: null,
			roleName: "Sound",
			timeZone: "UTC",
		}
		const acceptWorship = vi.fn()
		const acceptRehearsal = vi.fn()
		const rendered = render(
			<RequestInbox
				requests={
					[
						{
							...shared,
							accept: acceptWorship,
							eventStartsAt: "2026-12-05T10:00:00Z",
							id: "worship",
							sessionName: "Worship",
						},
						{
							...shared,
							accept: acceptRehearsal,
							eventStartsAt: "2026-12-03T19:00:00Z",
							id: "rehearsal",
							sessionName: "Rehearsal",
						},
					] as unknown as VolunteerRequestWithActions[]
				}
			/>,
		)
		const sessions = [...rendered.querySelectorAll("li")].map((item) => item.textContent)

		expect(sessions).toHaveLength(2)
		expect(sessions[0]).toContain("Rehearsal")
		expect(sessions[1]).toContain("Worship")
		const accepts = [...rendered.querySelectorAll("button")].filter((button) =>
			button.textContent?.includes("Accept"),
		)
		expect(accepts).toHaveLength(1)

		act(() => accepts[0].click())

		expect(acceptRehearsal).toHaveBeenCalledOnce()
		expect(acceptWorship).not.toHaveBeenCalled()
	})
})
