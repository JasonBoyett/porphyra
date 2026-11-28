import { expect, test } from "./golden-helper"

test.setTimeout(60_000)

test("development user opens the application", async ({ golden, page }) => {
	await golden.open("/app", async () => {
		await expect(
			page.getByRole("heading", { name: "Serve your churches with clarity." }),
		).toBeVisible()
	})

	await page.getByRole("link", { name: "Planning" }).click()
	await expect(page.getByRole("heading", { name: "Planning" })).toBeVisible()
	await expect(page.getByRole("link", { name: /Grace Harbor Church/ })).toBeVisible()
	await expect(page.getByText("Open planning", { exact: true })).toHaveCount(0)
	await golden.capture("planning")
})
