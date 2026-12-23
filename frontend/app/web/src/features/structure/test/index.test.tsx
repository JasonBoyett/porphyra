// @vitest-environment jsdom

import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { renderApplication, type RenderedApplication } from "@/test/helpers"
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

describe("church structure pages", () => {
	let rendered: RenderedApplication | undefined
	let originalPath = ""
	const rejectNetwork = () => {
		throw new Error("Structure tests must use the injected mock API client")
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

	const open = async (path: string) => {
		originalPath = `${window.location.pathname}${window.location.search}`
		window.history.replaceState({}, "", path)
		rendered = await renderApplication()
	}
	const text = () => rendered?.container.textContent ?? ""
	const button = (label: string) =>
		Array.from(rendered?.container.querySelectorAll("button") ?? []).find((candidate) =>
			candidate.textContent?.trim().startsWith(label),
		)
	const type = async (selector: string, value: string) => {
		const input = rendered!.container.querySelector<HTMLInputElement>(selector)!
		await act(async () => {
			const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
			setter.call(input, value)
			input.dispatchEvent(new Event("input", { bubbles: true }))
		})
		return input
	}
	const submit = async (input: HTMLInputElement) => {
		await act(async () => input.form!.requestSubmit())
	}
	const grace = () => findMockChurchByName("Grace Harbor Church")!

	it("opens campuses and ministries from the overview cards", async () => {
		await open(`/app/planning/${grace().id}`)
		await waitFor(() => expect(text()).toContain("Ministries"))

		const hrefs = Array.from(rendered!.container.querySelectorAll("a")).map((link) =>
			decodeURIComponent(link.getAttribute("href") ?? ""),
		)
		for (const section of ["campuses", "ministries"]) {
			expect(hrefs).toContain(`/app/planning/${grace().id}/${section}`)
		}
		// Teams are reached through their ministry, so there is no flat teams page.
		expect(hrefs).not.toContain(`/app/planning/${grace().id}/teams`)
	})

	it("lists ministries with their teams and creates both inline", async () => {
		await open(`/app/planning/${grace().id}/ministries`)
		await waitFor(() => expect(text()).toContain("Music"))
		expect(text()).toContain("Band")

		const teamName = await type("input[id^='ministry-new-team-']", "Tech crew")
		await submit(teamName)
		await waitFor(() => expect(text()).toContain("Tech crew"))
		expect(Object.values(mockDatabase.teams).some((team) => team.name === "Tech crew")).toBe(true)

		const ministryName = await type("#structure-new-ministry", "Media")
		await submit(ministryName)
		await waitFor(() => expect(text()).toContain("Media"))
		expect(text()).toContain("Add the first team")
	})

	it("renames a ministry in place and reports a clash", async () => {
		await open(`/app/planning/${grace().id}/ministries`)
		await waitFor(() => expect(text()).toContain("Music"))

		await act(async () => button("Rename")!.click())
		const input = rendered!.container.querySelector<HTMLInputElement>(
			"input[id^='rename-ministry-']",
		)!
		await type(`[id="${input.id}"]`, "music")
		await submit(input)
		await waitFor(() => expect(text()).toContain("already in use"))

		await type(`[id="${input.id}"]`, "Youth")
		await submit(input)
		await waitFor(() => expect(text()).toContain("Youth"))
	})

	it("refuses to delete a ministry that is still in use and deletes an empty one", async () => {
		await open(`/app/planning/${grace().id}/ministries`)
		await waitFor(() => expect(text()).toContain("Music"))

		await act(async () => button("Delete")!.click())
		await act(async () => button("Yes, delete")!.click())
		await waitFor(() => expect(text()).toContain("Nothing is deleted while it's in use"))
		expect(Object.values(mockDatabase.ministries).some((m) => m.name === "Kids")).toBe(true)

		await act(async () => button("Cancel")!.click())
		const ministryName = await type("#structure-new-ministry", "Temporary")
		await submit(ministryName)
		await waitFor(() => expect(text()).toContain("Temporary"))
		const temporary = Object.values(mockDatabase.ministries).find((m) => m.name === "Temporary")!

		// The empty ministry is the last card, so its Delete button is the last one.
		const deletes = Array.from(rendered!.container.querySelectorAll("button")).filter(
			(candidate) => candidate.textContent?.trim() === "Delete",
		)
		await act(async () => deletes.at(-1)!.click())
		await act(async () => button("Yes, delete")!.click())
		await waitFor(() => expect(mockDatabase.ministries[temporary.id]).toBeUndefined())
	})

	it("changes a ministry's scheduling detail and explains each level", async () => {
		await open(`/app/planning/${grace().id}/ministries`)
		await waitFor(() => expect(text()).toContain("Scheduling detail"))
		const music = Object.values(mockDatabase.ministries).find((m) => m.name === "Music")!

		const select = rendered!.container.querySelector<HTMLSelectElement>(
			`[id="ministry-level-${music.id}"]`,
		)!
		await act(async () => {
			select.value = "detailed"
			select.dispatchEvent(new Event("change", { bubbles: true }))
		})

		await waitFor(() => expect(music.schedulingLevel).toBe("detailed"))
		await waitFor(() => expect(text()).toContain("Adds locations, role conflicts and rules"))
	})

	it("opens a team from its ministry card and links back to ministries", async () => {
		await open(`/app/planning/${grace().id}/ministries`)
		await waitFor(() => expect(text()).toContain("Band"))

		const band = Object.values(mockDatabase.teams).find((team) => team.name === "Band")!
		const link = Array.from(rendered!.container.querySelectorAll("a")).find(
			(candidate) =>
				decodeURIComponent(candidate.getAttribute("href") ?? "") ===
				`/app/planning/${grace().id}/teams/${band.id}`,
		)!
		await act(async () => (link as HTMLElement).click())

		await waitFor(() => expect(text()).toContain("People on this team"))
		expect(text()).toContain("Music")
		const crumbs = Array.from(rendered!.container.querySelectorAll("nav a")).map((candidate) =>
			decodeURIComponent(candidate.getAttribute("href") ?? ""),
		)
		expect(crumbs).toContain(`/app/planning/${grace().id}/ministries`)
	})

	it("shows a team's people and blocks deleting a team with people", async () => {
		const band = Object.values(mockDatabase.teams).find((team) => team.name === "Band")!
		await open(`/app/planning/${grace().id}/teams/${band.id}`)
		await waitFor(() => expect(text()).toContain("People on this team"))

		await act(async () => button("Delete")!.click())
		await act(async () => button("Yes, delete")!.click())
		await waitFor(() => expect(text()).toContain("still has people"))
		expect(mockDatabase.teams[band.id]).toBeDefined()
	})

	it("lists campuses, marks the primary one and adds another", async () => {
		await open(`/app/planning/${grace().id}/campuses`)
		await waitFor(() => expect(text()).toContain("Primary"))
		const before = Object.values(mockDatabase.campuses).filter(
			(campus) => campus.churchId === grace().id,
		).length

		await act(async () => button("Add a campus")!.click())
		await type("#workspace-campus-name", "Northside")
		const form = rendered!.container.querySelector<HTMLFormElement>("form")!
		await act(async () => form.requestSubmit())

		await waitFor(() => expect(text()).toContain("Northside"))
		expect(
			Object.values(mockDatabase.campuses).filter((campus) => campus.churchId === grace().id),
		).toHaveLength(before + 1)
	})

	describe("campus images", () => {
		const images = () =>
			Array.from(rendered!.container.querySelectorAll("img"))
				.map((image) => image.getAttribute("src") ?? "")
				.filter((source) => source.startsWith("https://"))

		it("gives every campus its own generated image", async () => {
			await open(`/app/planning/${grace().id}/campuses`)
			await waitFor(() => expect(text()).toContain("Primary"))

			expect(images().length).toBeGreaterThan(1)
			expect(images().every((source) => source.includes("/landscape/"))).toBe(true)
			expect(new Set(images()).size).toBe(images().length)
		})
	})
})
