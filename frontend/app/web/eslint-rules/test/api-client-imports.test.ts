import { ESLint } from "eslint"
import { describe, expect, it } from "vitest"

const lint = async (code: string, filePath = "src/features/example.tsx") => {
	const eslint = new ESLint({ cwd: process.cwd() })
	const [result] = await eslint.lintText(code, { filePath })
	return result.messages
}

describe("production API client import boundary", () => {
	it.each([
		'import { apiClient } from "@/api/client"',
		'import { apiClient as client } from "@/api/client"',
		'import * as client from "@/api/client"',
		'import { apiClient } from "../../api/client"',
		'export { apiClient } from "@/api/client"',
	])("rejects runtime access: %s", async (code) => {
		expect(await lint(code)).toEqual([
			expect.objectContaining({ ruleId: "@typescript-eslint/no-restricted-imports" }),
		])
	})

	it.each([
		'import type { CampusEventPlanning } from "@/api/client"',
		'import { type CampusEventPlanning } from "@/api/client"',
	])("allows type imports: %s", async (code) => {
		expect(await lint(code)).toEqual([])
	})

	it("allows the dependency composition root to import the production client", async () => {
		expect(
			await lint('import { apiClient } from "@/api/client"', "src/app-dependencies.ts"),
		).toEqual([])
	})
})
