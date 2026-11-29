// @vitest-environment jsdom

import { act } from "react"
import { afterEach, describe, expect, it } from "vitest"

import { apiClient } from "@/api/client"
import { asViewer, renderApplication, type RenderedApplication } from "@/test/helpers"
import { findMockChurchByName, mockDatabase } from "@/test/mocks/api/database"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const waitFor = async (assertion: () => void) => {
	let lastError: unknown
	for (let attempt = 0; attempt < 50; attempt += 1) {
		try {
			assertion()
			return
		} catch (error) {
			lastError = error
			await new Promise((resolve) => setTimeout(resolve, 10))
		}
	}
	throw lastError
}

const replaceGlobalClientWith = (client: RenderedApplication["apiClient"]) => {
	const originalOperations = Object.fromEntries(
		Object.keys(apiClient).map((key) => [key, apiClient[key as keyof typeof apiClient]]),
	)
	Object.assign(apiClient, client)
	return () => Object.assign(apiClient, originalOperations)
}

describe("PlanningScheduleBoard", () => {
	let rendered: RenderedApplication | undefined
	let restoreApiClient: (() => void) | undefined
	let originalPath = ""

	afterEach(async () => {
		restoreApiClient?.()
		restoreApiClient = undefined
		if (rendered !== undefined) await rendered.unmount()
		rendered = undefined
		if (originalPath !== "") window.history.replaceState({}, "", originalPath)
	})

	it("presents church identity and campus context without redundant metadata", async () => {
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", "/app/planning")
		rendered = await renderApplication()

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Choose a church")
			expect(rendered?.container.textContent).toContain("Grace Harbor Church")
		})

		const churchLinks = rendered.container.querySelectorAll<HTMLAnchorElement>(
			'a[href^="/app/planning/churches/"]',
		)
		expect(churchLinks.length).toBeGreaterThan(0)
		expect(churchLinks[0]?.querySelector('[data-slot="avatar"]')).not.toBeNull()
		expect(churchLinks[0]?.textContent).toContain("1 upcoming event")
		expect(churchLinks[0]?.textContent).toContain("5 campuses")
		expect(churchLinks[0]?.textContent).toContain("4 ministry teams")
		expect(rendered.container.textContent).toContain("100 Main Street, Franklin, TN 37064, US")
		expect(churchLinks[0]?.textContent).not.toContain("Open planning")
		expect(churchLinks[0]?.textContent).not.toContain("Church Office")
	})

	it("renders planning data and refreshes the board after scheduling a volunteer", async () => {
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", "/app")
		rendered = await renderApplication()
		restoreApiClient = replaceGlobalClientWith(rendered.apiClient)

		await act(async () => {
			const event = Object.values(mockDatabase.campusEvents).find(
				(candidate) => candidate.title === "Sunday Worship Service",
			)
			expect(event).toBeDefined()
			window.history.pushState(
				{},
				"",
				`/app/planning/churches/${event?.churchId}/events/${event?.id}`,
			)
			window.dispatchEvent(new PopStateEvent("popstate"))
		})

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Sunday Worship Service")
			expect(rendered?.container.textContent).toContain("Band")
		})

		const scheduleButton = rendered.container.querySelector<HTMLButtonElement>(
			'[aria-label="Schedule a volunteer for Worship leader"]',
		)
		expect(scheduleButton).not.toBeNull()
		await act(async () => scheduleButton?.click())

		await waitFor(() => {
			expect(document.body.textContent).toContain("Schedule volunteer")
		})

		const volunteerButton = document.body.querySelector<HTMLButtonElement>(
			'[aria-label^="Send "][aria-label$=" a request"]',
		)
		expect(volunteerButton).not.toBeNull()
		await act(async () => volunteerButton?.click())

		await waitFor(() => {
			expect(
				Object.values(mockDatabase.volunteerRequests).some(
					(request) => request.roleName === "Worship leader" && request.status === "pending",
				),
			).toBe(true)
		})
		const eventId = Object.values(mockDatabase.campusEvents).find(
			(candidate) => candidate.title === "Sunday Worship Service",
		)?.id
		expect(eventId).toBeDefined()
		await act(async () => {
			await rendered?.queryClient.refetchQueries({
				queryKey: rendered?.apiClient.getCampusEventPlanning.queryKey({ event_id: eventId ?? "" }),
			})
		})

		await waitFor(() => {
			expect(
				rendered?.container.querySelector(
					'[aria-label="Worship leader: 0 accepted and 1 pending of 1"]',
				),
			).not.toBeNull()
		})
	})

	it("shows the church name, human-readable upcoming events, and event creation action", async () => {
		const church = findMockChurchByName("Grace Harbor Church")
		expect(church).toBeDefined()
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/churches/${church?.id}`)
		rendered = await renderApplication()

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Grace Harbor Church")
			expect(rendered?.container.textContent).toContain("Sunday Worship Service")
		})

		expect(rendered.container.textContent).toContain("Upcoming events")
		expect(rendered.container.textContent).not.toContain("Last Sunday's Worship Service")
		expect(rendered.container.textContent).not.toContain("2026-12-02T21:57")
		expect(
			Array.from(rendered.container.querySelectorAll("button")).some((button) =>
				button.textContent?.includes("Create event"),
			),
		).toBe(true)
	})

	it("offers event creation in the empty church schedule when permitted", async () => {
		const event = Object.values(mockDatabase.campusEvents)[0]
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", "/app")
		rendered = await renderApplication()
		for (const eventId of Object.keys(mockDatabase.campusEvents))
			delete mockDatabase.campusEvents[eventId]

		await act(async () => {
			window.history.pushState({}, "", `/app/planning/churches/${event.churchId}`)
			window.dispatchEvent(new PopStateEvent("popstate"))
		})

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("No upcoming events")
			expect(rendered?.container.textContent).toContain("Create the first event")
		})
		expect(
			Array.from(rendered.container.querySelectorAll("button")).filter((button) =>
				button.textContent?.includes("Create event"),
			),
		).toHaveLength(2)
	})

	it("hides event creation when the viewer lacks events.manage", async () => {
		const church = findMockChurchByName("Grace Harbor Church")
		expect(church).toBeDefined()
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/churches/${church?.id}`)
		rendered = await asViewer("amelia-brooks@grace-harbor-church.test")

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Grace Harbor Church")
			expect(rendered?.container.textContent).toContain("Sunday Worship Service")
		})

		expect(rendered.container.textContent).not.toContain("Create event")
	})

	it("shows the localized empty state when the viewer has no planning events", async () => {
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", "/app")
		rendered = await renderApplication()
		restoreApiClient = replaceGlobalClientWith(rendered.apiClient)
		for (const eventId of Object.keys(mockDatabase.campusEvents))
			delete mockDatabase.campusEvents[eventId]

		await act(async () => {
			window.history.pushState({}, "", "/app/planning")
			window.dispatchEvent(new PopStateEvent("popstate"))
		})

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("No events are available to plan yet.")
		})
	})
})
