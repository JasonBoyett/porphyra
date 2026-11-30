import type { ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { TranslationProvider } from "@/localization"
import { porphyraCatalog } from "@porphyra/frontend/localization"
import { ChurchPicker } from ".."
import type { ChurchPickerProps } from "../types"

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

const location = (
	overrides: Partial<ChurchPickerProps["churches"][number]["campuses"][number]["location"]> = {},
) => ({
	addressLine1: null,
	addressLine2: null,
	city: null,
	region: null,
	postalCode: null,
	countryCode: null,
	timeZone: "America/Chicago",
	...overrides,
})

const church = (
	id: string,
	campuses: ChurchPickerProps["churches"][number]["campuses"],
	ministries: ChurchPickerProps["churches"][number]["ministries"] = [],
): ChurchPickerProps["churches"][number] => ({
	id,
	avatarUrl: "",
	name: `${id} Church`,
	description: `${id} description`,
	campuses,
	ministries,
})

describe("ChurchPicker", () => {
	it("adapts campus detail to the number of campuses", () => {
		const churches: ChurchPickerProps["churches"] = [
			church("Single", [
				{
					id: "single-campus",
					name: "Main Campus",
					location: location({
						addressLine1: "100 Main Street",
						city: "Franklin",
						region: "TN",
						postalCode: "37064",
						countryCode: "US",
					}),
				},
			]),
			church("Double", [
				{ id: "north", name: "North Campus", location: location({ city: "Nashville" }) },
				{ id: "south", name: "South Campus", location: location({ city: "Franklin" }) },
			]),
			church("Many", [
				{ id: "one", name: "Hidden One", location: location() },
				{ id: "two", name: "Hidden Two", location: location() },
				{ id: "three", name: "Hidden Three", location: location() },
			]),
		]

		const markup = renderToStaticMarkup(
			<TranslationProvider catalog={porphyraCatalog}>
				<ChurchPicker
					churches={churches}
					eventCountByChurchId={{ Double: 2, Single: 1 }}
					hasNoEvents={false}
					isError={false}
					isLoading={false}
				/>
			</TranslationProvider>,
		)

		expect(markup).toContain("100 Main Street, Franklin, TN 37064, US")
		expect(markup).toContain("1 upcoming event")
		expect(markup).toContain("2 upcoming events")
		expect(markup).toContain("No upcoming events")
		expect(markup).toContain("North Campus · Nashville")
		expect(markup).toContain("South Campus · Franklin")
		expect(markup).toContain("3 campuses")
		expect(markup).not.toContain("Hidden One")
	})

	it("collapses four or more ministry teams into a localized count", () => {
		const campus = { id: "main", name: "Main", location: location() }
		const churches: ChurchPickerProps["churches"] = [
			church(
				"Named teams",
				[campus],
				[
					{
						id: "ministry-one",
						name: "Worship",
						teams: [
							{ id: "one", name: "One" },
							{ id: "two", name: "Two" },
							{ id: "three", name: "Three" },
						],
					},
				],
			),
			church(
				"Counted teams",
				[{ ...campus, id: "other-main" }],
				[
					{
						id: "ministry-two",
						name: "Kids",
						teams: [
							{ id: "four", name: "Hidden Four" },
							{ id: "five", name: "Hidden Five" },
							{ id: "six", name: "Hidden Six" },
							{ id: "seven", name: "Hidden Seven" },
						],
					},
				],
			),
		]

		const markup = renderToStaticMarkup(
			<TranslationProvider catalog={porphyraCatalog}>
				<ChurchPicker
					churches={churches}
					eventCountByChurchId={{}}
					hasNoEvents={false}
					isError={false}
					isLoading={false}
				/>
			</TranslationProvider>,
		)

		expect(markup).toContain("Worship · One")
		expect(markup).toContain("Worship · Three")
		expect(markup).toContain("4 ministry teams")
		expect(markup).not.toContain("Hidden Four")
	})
})
