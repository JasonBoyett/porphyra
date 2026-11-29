import { expect, test } from "./golden-helper"

test.setTimeout(60_000)

test("development user opens the application", async ({ golden, page }) => {
	await golden.open("/app", async () => {
		await expect(
			page.getByRole("heading", { name: "Serve your churches with clarity." }),
		).toBeVisible()
		await expect(page.getByRole("link", { name: "Planning Plan services and" })).toBeVisible()
		await expect(page.getByRole("link", { name: "Volunteer Review your schedule" })).toBeVisible()
		await expect(page.getByRole("link", { name: "Kiosk Create a simple" })).toBeVisible()
		await expect(page.getByRole("link", { name: "Overview" })).toHaveCount(0)
	})

	await page.getByRole("navigation").getByRole("link", { name: "Planning", exact: true }).click()
	await expect(page.getByRole("heading", { name: "Planning" })).toBeVisible()
	await expect(page.getByRole("link", { name: /Grace Harbor Church/ })).toBeVisible()
	await expect(page.getByText("Open planning", { exact: true })).toHaveCount(0)
	await golden.capture("planning")

	await page.getByRole("link", { name: "Porphyra" }).click()
	await expect(page).toHaveURL(/\/app\/?$/)
})
