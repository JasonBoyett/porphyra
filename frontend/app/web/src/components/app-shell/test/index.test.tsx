// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"

import { renderApplication } from "@/test/helpers"

afterEach(() => {
	window.history.replaceState({}, "", "/")
})

describe("authenticated application shell", () => {
	it("renders the dashboard checkpoint with approved API copy", async () => {
		window.history.replaceState({}, "", "/app")
		const rendered = await renderApplication()

		await vi.waitFor(() => {
			expect(rendered.container.textContent).toContain("Serve your churches with clarity")
			expect(rendered.container.textContent).toContain(
				"Plan services and coordinate ministry teams",
			)
		})
		expect(rendered.container.querySelector('main a[href="/app/planning"]')?.textContent).toContain(
			"Planning",
		)

		await expect(rendered.unmount()).resolves.toBeUndefined()
	})
})
