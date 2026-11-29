import type { ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { TranslationProvider } from "@/localization"
import { porphyraCatalog } from "@porphyra/frontend/localization"
import { Dashboard } from ".."

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

describe("Dashboard", () => {
	it("directs the viewer to each application area", () => {
		const markup = renderToStaticMarkup(
			<TranslationProvider catalog={porphyraCatalog} localizationTest>
				<Dashboard viewerName="A2:44 Tech" />
			</TranslationProvider>,
		)

		expect(markup).toContain('href="/app/planning"')
		expect(markup).toContain('href="/app/volunteers"')
		expect(markup).toContain('href="/app/kiosk"')
		expect(markup).toContain("Plan services and coordinate ministry teams")
		expect(markup).toContain("Review your schedule, respond to requests")
		expect(markup).toContain("Create a simple, welcoming check-in experience")
	})
})
