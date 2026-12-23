// @vitest-environment jsdom
import { porphyraCatalog } from "@porphyra/frontend/localization"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { TranslationProvider } from "@/localization"
import { mockDatabase } from "@/test/mocks/api/database"
import { planningResponse } from "@/test/mocks/api/operations/getCampusEventPlanning"
import { EventDoors } from ".."
import type { EventDoorsProps } from "../types"

const render = (event: EventDoorsProps["event"]) =>
	renderToStaticMarkup(
		<TranslationProvider catalog={porphyraCatalog}>
			<EventDoors event={event} />
		</TranslationProvider>,
	)

it("warns only when someone arrives before building access, independent of public doors", () => {
	const event = planningResponse(Object.keys(mockDatabase.campusEvents)[0])
	const start = Date.parse(event.startsAt)
	const early = new Date(start - 60 * 60_000).toISOString()
	const doors = {
		...event,
		ministries: [],
		buildingOpensAt: event.startsAt,
		publicDoorsAt: new Date(start + 15 * 60_000).toISOString(),
	}
	expect(render(doors)).not.toContain("keyholder")
	expect(render({ ...doors, sessions: [{ ...event.sessions![0], startsAt: early }] })).toContain(
		"keyholder",
	)
	expect(render({ ...doors, buildingOpensAt: null })).toContain("Public doors open")
})
