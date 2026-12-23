import { createRouter } from "@tanstack/react-router"
import { describe, expect, it } from "vitest"

import { routeTree } from "@/routeTree.gen"

import { Route as calendarRoute } from "./$churchId/index"

describe("church routes", () => {
	it("keeps the displayed month aligned with a linked calendar day", () => {
		const validate = calendarRoute.options.validateSearch
		if (typeof validate !== "function") throw new Error("Missing calendar search validator")
		expect(validate({ day: "2028-02-29", month: "2028-03" })).toEqual({
			day: "2028-02-29",
			month: "2028-02",
		})
		expect(validate({ day: "2028-02-30", month: "2028-03" })).toEqual({ month: "2028-03" })
	})

	it("registers the authenticated entry and management URLs", () => {
		const router = createRouter({
			context: {
				apiClient: undefined!,
				auth: undefined!,
				queryClient: undefined!,
			},
			routeTree,
		})
		const churchRoutes = Object.keys(router.routesByPath)

		expect(churchRoutes).toContain("/app/planning/new")
		expect(churchRoutes).toContain("/app/planning/$churchId")
		expect(churchRoutes).toContain("/app/planning/$churchId/events")
	})
})
