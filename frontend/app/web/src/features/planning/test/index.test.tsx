// @vitest-environment jsdom

import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { upcomingLocalDateTime } from "@/test/helpers/upcoming"
import { asViewer, renderApplication, type RenderedApplication } from "@/test/helpers"
import { findMockChurchByName, mockDatabase } from "@/test/mocks/api/database"

Object.assign(globalThis, {
	IS_REACT_ACT_ENVIRONMENT: true,
	ResizeObserver: class {
		disconnect() {}
		observe() {}
		unobserve() {}
	},
})

const waitFor = (assertion: () => void) => vi.waitFor(assertion, { interval: 10, timeout: 3000 })

describe("PlanningScheduleBoard", () => {
	let rendered: RenderedApplication | undefined
	let originalPath = ""
	const rejectNetwork = () => {
		throw new Error("Planning tests must use the injected mock API client")
	}
	const fetchRequest = vi.fn(rejectNetwork)
	const xhrRequest = vi.fn(rejectNetwork)

	beforeEach(() => {
		fetchRequest.mockClear()
		xhrRequest.mockClear()
		vi.stubGlobal("fetch", fetchRequest)
		vi.spyOn(XMLHttpRequest.prototype, "send").mockImplementation(xhrRequest)
	})

	afterEach(async () => {
		try {
			if (rendered !== undefined) await rendered.unmount()
		} finally {
			rendered = undefined
			if (originalPath !== "") window.history.replaceState({}, "", originalPath)
			vi.restoreAllMocks()
			vi.unstubAllGlobals()
		}
		expect(fetchRequest).not.toHaveBeenCalled()
		expect(xhrRequest).not.toHaveBeenCalled()
	})

	it("opens the event route directly using only the injected mock client", async () => {
		const event = Object.values(mockDatabase.campusEvents).find(
			(candidate) => candidate.title === "Sunday Worship Service",
		)
		expect(event).toBeDefined()
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/${event!.churchId}/events/${event!.id}`)
		rendered = await renderApplication()

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Sunday Worship Service")
			expect(rendered?.container.textContent).toContain("Band")
			expect(rendered?.container.textContent).toContain("Event actions")
		})
	})

	it("adds an internal session, follows its roster, and edits the selected session", async () => {
		const event = Object.values(mockDatabase.campusEvents).find(
			(item) => item.title === "Sunday Worship Service",
		)!
		originalPath = window.location.pathname + window.location.search
		window.history.replaceState({}, "", `/app/planning/${event.churchId}/events/${event.id}`)
		rendered = await renderApplication()
		const button = (label: string) =>
			[
				...rendered!.container.querySelectorAll("button"),
				...document.body.querySelectorAll("button"),
			].find((item) => item.textContent?.trim() === label)
		await waitFor(() => expect(button("Add session")).toBeDefined())
		expect(rendered.container.querySelector('[aria-label="Planned teams"]')?.textContent).toContain(
			"Band",
		)
		await act(async () => button("Add session")!.click())
		const field = (name: string) =>
			document.querySelector<HTMLInputElement>(`[role="dialog"] [name="${name}"]`)!
		expect(field("visibility").value).toBe("internal")
		expect(field("dayOffset").value).toBe("0")
		field("name").value = "Lessons learned"
		field("dayOffset").value = "2"
		field("localStart").value = "19:00"
		field("durationMinutes").value = "45"
		await act(async () => button("Save")!.click())
		const selected = () =>
			rendered?.container.querySelector('[aria-label="Sessions"] [aria-checked="true"]')
		await waitFor(() => expect(selected()?.textContent).toContain("Lessons learned"))
		const session = mockDatabase.campusEvents[event.id].sessions?.find((item) => !item.isPrimary)
		expect(session).toMatchObject({
			dayOffset: 2,
			localStart: "19:00",
			durationMinutes: 45,
			isPublic: false,
		})
		expect(new URLSearchParams(window.location.search).get("session")).toBe(session?.id)
		expect(
			rendered.container.querySelector('[aria-label="Planned teams"]')?.textContent,
		).not.toContain("Band")
		await act(async () => button("Edit session")!.click())
		field("name").value = "Volunteer debrief"
		field("visibility").value = "public"
		await act(async () => button("Save")!.click())
		await waitFor(() => expect(selected()?.textContent).toContain("Volunteer debrief"))
		expect(selected()?.textContent).toContain("Public")
		expect(mockDatabase.campusEvents[event.id].sessions).toHaveLength(2)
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
			'a[href^="/app/planning/"]',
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

		await act(async () => {
			const event = Object.values(mockDatabase.campusEvents).find(
				(candidate) => candidate.title === "Sunday Worship Service",
			)
			expect(event).toBeDefined()
			window.history.pushState({}, "", `/app/planning/${event?.churchId}/events/${event?.id}`)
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

	it("lets an authorized planner edit an event from its actions menu", async () => {
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", "/app")
		rendered = await renderApplication()
		const event = Object.values(mockDatabase.campusEvents).find(
			(candidate) => candidate.title === "Sunday Worship Service",
		)
		expect(event).toBeDefined()
		await act(async () => {
			window.history.pushState({}, "", `/app/planning/${event?.churchId}/events/${event?.id}`)
			window.dispatchEvent(new PopStateEvent("popstate"))
		})

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Sunday Worship Service")
		})
		const actionsButton = Array.from(
			rendered.container.querySelectorAll<HTMLButtonElement>("button"),
		).find((button) => button.textContent?.includes("Event actions"))
		expect(actionsButton).toBeDefined()
		await act(async () => {
			actionsButton?.dispatchEvent(
				new MouseEvent("pointerdown", { bubbles: true, button: 0, ctrlKey: false }),
			)
		})
		await waitFor(() => {
			expect(document.body.textContent).toContain("Edit event")
		})

		const editItem = Array.from(
			document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'),
		).find((item) => item.textContent?.includes("Edit event"))
		expect(editItem).toBeDefined()
		await act(async () => editItem?.click())

		await waitFor(() => {
			expect(document.body.textContent).toContain("Update the event details and service time.")
		})
		const titleInput = document.body.querySelector<HTMLInputElement>('input[name="title"]')
		expect(titleInput).not.toBeNull()
		titleInput!.value = "Edited Sunday Worship Service"
		const saveButton = Array.from(document.body.querySelectorAll<HTMLButtonElement>("button")).find(
			(button) => button.textContent?.includes("Save changes"),
		)
		await act(async () => saveButton?.click())

		await waitFor(() => {
			expect(mockDatabase.campusEvents[event!.id].title).toBe("Edited Sunday Worship Service")
		})
	})

	it("hides event actions from members without event management permission", async () => {
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", "/app")
		const initialEvent = Object.values(mockDatabase.campusEvents).find(
			(candidate) => candidate.title === "Sunday Worship Service",
		)
		const initialMembership = Object.values(mockDatabase.churchMemberships).find(
			(candidate) =>
				candidate.churchId === initialEvent?.churchId &&
				mockDatabase.users[candidate.userId].email !== "dev@a244.tech",
		)
		expect(initialMembership).toBeDefined()
		const viewerEmail = mockDatabase.users[initialMembership!.userId].email
		rendered = await asViewer(viewerEmail)
		const event = Object.values(mockDatabase.campusEvents).find(
			(candidate) => candidate.title === "Sunday Worship Service",
		)
		expect(event).toBeDefined()
		await act(async () => {
			window.history.pushState({}, "", `/app/planning/${event?.churchId}/events/${event?.id}`)
			window.dispatchEvent(new PopStateEvent("popstate"))
		})

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Sunday Worship Service")
		})
		expect(rendered.container.textContent).not.toContain("Event actions")
		expect(rendered.container.textContent).not.toContain("Add session")
	})

	it("shows the church name, human-readable upcoming events, and event creation action", async () => {
		const church = findMockChurchByName("Grace Harbor Church")
		expect(church).toBeDefined()
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/${church?.id}/events`)
		rendered = await renderApplication()

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Grace Harbor Church")
			expect(rendered?.container.textContent).toContain("Sunday Worship Service")
		})

		expect(rendered.container.textContent).toContain("Upcoming events")
		expect(rendered.container.textContent).not.toContain("Last Sunday's Worship Service")
		expect(rendered.container.textContent).not.toContain("2026-12-02T21:57")
		expect(
			Array.from(rendered.container.querySelectorAll("a")).some((link) =>
				link.textContent?.includes("Create event"),
			),
		).toBe(true)
	})

	it("opens the correct campus series from a projected date without creating a plan", async () => {
		const church = findMockChurchByName("Grace Harbor Church")!
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/${church.id}/events`)
		rendered = await renderApplication()
		const initial = Object.keys(mockDatabase.campusEvents)
		const link = () =>
			Array.from(rendered!.container.querySelectorAll("a")).find(
				(anchor) =>
					anchor.textContent?.includes("From series") &&
					anchor.textContent.includes("Sunday Worship Service · Downtown"),
			)
		await waitFor(() => expect(link()).toBeDefined())
		await act(async () => link()!.click())
		await waitFor(() => {
			expect(rendered?.container.querySelector("h1")?.textContent).toBe("Sunday Worship Service")
			expect(rendered?.container.textContent).toContain("Worship leader")
			expect(rendered?.container.textContent).toContain("Edit recurring event")
			expect(rendered?.container.textContent).toContain("Customize this date")
		})
		expect(Object.keys(mockDatabase.campusEvents)).toEqual(initial)
	})

	it("opens an urgent date from the reminder and clears it when saved", async () => {
		const church = findMockChurchByName("Grace Harbor Church")!
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/${church.id}/events`)
		rendered = await renderApplication()
		const reminder = () =>
			Array.from(rendered!.container.querySelectorAll("[role=alert] li")).find((item) =>
				item.textContent?.includes("Choir rehearsal"),
			)
		await waitFor(() => expect(reminder()).toBeDefined())
		const alerts = rendered.container.querySelector("[role=alert] ul")!
		expect(alerts.firstElementChild?.textContent).toContain("Severe")
		expect(alerts.lastElementChild?.textContent).toContain("Warning")
		const date = reminder()!.querySelector("time")!.dateTime
		await act(async () => reminder()!.querySelector("button")!.click())
		const form = document.querySelector<HTMLInputElement>("#series-title")!.form!
		expect(form.querySelector("#series-reminder-days")).toBeNull()
		await act(async () => form.requestSubmit())
		await waitFor(() => expect(reminder()).toBeUndefined())
		expect(
			Object.values(mockDatabase.campusEvents).some(
				(event) => event.originalOccurrenceAt === date && event.title === "Choir rehearsal",
			),
		).toBe(true)
	})

	it("reviews affected plans when a series changes and lets planners skip or sync them", async () => {
		const church = findMockChurchByName("Grace Harbor Church")!
		const series = Object.values(mockDatabase.recurringEvents).find(
			(item) => item.title === "Sunday Worship Service" && item.revision > 1,
		)!
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/${church.id}/events/series/${series.id}`)
		rendered = await renderApplication()
		const button = (text: string) =>
			[
				...Array.from(rendered!.container.querySelectorAll("button")),
				...Array.from(document.querySelectorAll("button")),
			].find((candidate) => candidate.textContent?.trim() === text)
		const planned = () =>
			Object.values(mockDatabase.campusEvents).filter(
				(event) => event.recurringEventId === series.id && Date.parse(event.startsAt) > Date.now(),
			)

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Series changes available")
		})
		expect(planned().every((event) => event.seriesRevision === series.revision - 1)).toBe(true)

		await act(async () => button("Edit recurring event")!.click())
		const description = document.querySelector<HTMLInputElement>("#series-description")!
		await act(async () => {
			const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
			setter.call(description, "A new description")
			description.dispatchEvent(new Event("input", { bubbles: true }))
		})
		await act(async () => description.form!.requestSubmit())

		await waitFor(() => {
			expect(document.body.textContent).toContain("upcoming event is affected")
		})
		const revision = mockDatabase.recurringEvents[series.id].revision
		expect(revision).toBe(series.revision + 1)
		await act(async () => button("Skip")!.click())
		expect(document.body.textContent).toContain("Skipped")
		expect(planned().every((event) => event.seriesRevision !== revision)).toBe(true)

		await act(async () => button("Done")!.click())
		await act(async () => button("Sync")!.click())
		await waitFor(() => {
			expect(planned().every((event) => event.seriesRevision === revision)).toBe(true)
		})
	})

	it("keeps projected dates virtual until a planner saves a change", async () => {
		const church = findMockChurchByName("Grace Harbor Church")!
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/${church.id}/events`)
		rendered = await renderApplication()
		const initial = Object.keys(mockDatabase.campusEvents).length
		const customize = () =>
			Array.from(rendered!.container.querySelectorAll("button")).find((button) =>
				button.textContent?.includes("Customize this date"),
			)
		await waitFor(() => expect(customize()).toBeDefined())
		await act(async () => customize()!.click())
		expect(Object.keys(mockDatabase.campusEvents)).toHaveLength(initial)
		const title = document.querySelector<HTMLInputElement>("#series-title")!
		title.value = "Local plan only"
		await act(async () => title.form!.requestSubmit())
		await waitFor(() => expect(rendered?.container.textContent).toContain("Local plan only"))
		const events = Object.values(mockDatabase.campusEvents)
		expect(events).toHaveLength(initial + 1)
		const saved = events.find((e) => e.title === "Local plan only")!
		expect(saved.originalOccurrenceAt).toBe(saved.startsAt)
		expect(mockDatabase.recurringEvents[saved.recurringEventId!].title).not.toBe(saved.title)
		expect(
			Object.values(mockDatabase.campusEventMinistries).some((m) => m.campusEventId === saved.id),
		).toBe(true)
	})

	it("offers event creation in the empty church schedule when permitted", async () => {
		const event = Object.values(mockDatabase.campusEvents)[0]
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", "/app")
		rendered = await renderApplication()
		mockDatabase.recurringEvents = {}
		for (const eventId of Object.keys(mockDatabase.campusEvents))
			delete mockDatabase.campusEvents[eventId]

		await act(async () => {
			window.history.pushState({}, "", `/app/planning/${event.churchId}/events`)
			window.dispatchEvent(new PopStateEvent("popstate"))
		})

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("No upcoming events")
			expect(rendered?.container.textContent).toContain("Create the first event")
		})
		expect(
			Array.from(rendered.container.querySelectorAll("a")).filter((link) =>
				link.textContent?.includes("Create event"),
			),
		).toHaveLength(2)
	})

	it("persists and resumes a multi-step event draft before publishing it", async () => {
		const church = findMockChurchByName("Grace Harbor Church")
		expect(church).toBeDefined()
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/${church?.id}/events`)
		rendered = await renderApplication()

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Create event")
		})
		const createLink = Array.from(rendered.container.querySelectorAll<HTMLAnchorElement>("a")).find(
			(link) => link.textContent?.includes("Create event"),
		)
		expect(createLink).toBeDefined()
		await act(async () => createLink?.click())

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Set up an event")
		})
		const titleInput = rendered.container.querySelector<HTMLInputElement>('input[name="title"]')
		const startsAtInput =
			rendered.container.querySelector<HTMLInputElement>('input[name="startsAt"]')
		expect(titleInput).not.toBeNull()
		expect(startsAtInput).not.toBeNull()
		await act(async () => {
			titleInput!.value = "Christmas Eve Gathering"
			titleInput!.dispatchEvent(new Event("input", { bubbles: true }))
			startsAtInput!.value = upcomingLocalDateTime(14, 18)
			startsAtInput!.dispatchEvent(new Event("input", { bubbles: true }))
		})
		const continueDetails = Array.from(
			rendered.container.querySelectorAll<HTMLButtonElement>("button"),
		).find((button) => button.textContent?.includes("Save and continue"))
		expect(continueDetails).toBeDefined()
		expect(continueDetails?.form?.checkValidity()).toBe(true)
		await act(async () => continueDetails?.form?.requestSubmit(continueDetails))

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Choose ministries")
		})
		const ministryCheckbox =
			rendered.container.querySelector<HTMLButtonElement>('[data-slot="checkbox"]')
		expect(ministryCheckbox).not.toBeNull()
		await act(async () => ministryCheckbox?.click())
		const continueButton = Array.from(
			rendered.container.querySelectorAll<HTMLButtonElement>("button"),
		).find((button) => button.textContent?.includes("Save and continue"))
		await act(async () => continueButton?.form?.requestSubmit(continueButton))

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Choose teams")
		})
		const teamCheckbox =
			rendered.container.querySelector<HTMLButtonElement>('[data-slot="checkbox"]')
		expect(teamCheckbox).not.toBeNull()
		await act(async () => teamCheckbox?.click())
		const saveTeams = Array.from(
			rendered.container.querySelectorAll<HTMLButtonElement>("button"),
		).find((button) => button.textContent?.includes("Save teams"))
		await act(async () => saveTeams?.form?.requestSubmit(saveTeams))

		const draft = Object.values(mockDatabase.campusEvents).find(
			(event) => event.title === "Christmas Eve Gathering",
		)
		expect(draft?.status).toBe("draft")
		expect(
			Object.values(mockDatabase.campusEventTeams).some((team) => {
				const ministry = mockDatabase.campusEventMinistries[team.campusEventMinistryId]
				return ministry?.campusEventId === draft?.id
			}),
		).toBe(true)

		await act(async () => {
			window.history.pushState({}, "", `/app/planning/${church?.id}/events`)
			window.dispatchEvent(new PopStateEvent("popstate"))
		})
		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Christmas Eve Gathering")
			expect(rendered?.container.textContent).toContain("Draft")
		})
		const resumeLink = Array.from(rendered.container.querySelectorAll<HTMLAnchorElement>("a")).find(
			(link) => link.textContent?.includes("Christmas Eve Gathering"),
		)
		expect(resumeLink).not.toBeNull()
		await act(async () => resumeLink?.click())
		await waitFor(() => {
			expect(
				rendered?.container.querySelector<HTMLInputElement>('input[name="title"]')?.value,
			).toBe("Christmas Eve Gathering")
		})

		const teamsStep = Array.from(
			rendered.container.querySelectorAll<HTMLButtonElement>("button"),
		).find((button) => button.textContent?.trim().endsWith("Teams"))
		await act(async () => teamsStep?.click())
		await waitFor(() => {
			expect(
				rendered?.container.querySelector('[data-slot="checkbox"][data-state="checked"]'),
			).not.toBeNull()
		})
		const publish = Array.from(
			rendered.container.querySelectorAll<HTMLButtonElement>("button"),
		).find((button) => button.textContent?.includes("Publish event"))
		await act(async () => publish?.form?.requestSubmit(publish))
		await waitFor(() => {
			expect(mockDatabase.campusEvents[draft!.id].status).toBe("published")
		})
	})

	it("hides event creation when the viewer lacks events.manage", async () => {
		const church = findMockChurchByName("Grace Harbor Church")
		expect(church).toBeDefined()
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", `/app/planning/${church?.id}/events`)
		rendered = await asViewer("amelia-brooks@grace-harbor-church.test")

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Grace Harbor Church")
			expect(rendered?.container.textContent).toContain("Sunday Worship Service")
		})

		expect(rendered.container.textContent).not.toContain("Create event")
	})

	it("keeps churches visible when the viewer has no planning events", async () => {
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", "/app")
		rendered = await renderApplication()
		for (const eventId of Object.keys(mockDatabase.campusEvents))
			delete mockDatabase.campusEvents[eventId]

		await act(async () => {
			window.history.pushState({}, "", "/app/planning")
			window.dispatchEvent(new PopStateEvent("popstate"))
		})

		await waitFor(() => {
			expect(rendered?.container.textContent).toContain("Grace Harbor Church")
			expect(rendered?.container.textContent).not.toContain("No church yet")
		})
	})
})
