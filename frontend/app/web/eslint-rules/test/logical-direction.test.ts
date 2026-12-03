import { ESLint } from "eslint"
import { describe, expect, it } from "vitest"

import { logicalClass } from "../logical-direction.mjs"

const lint = async (code: string, fix = false) => {
	const eslint = new ESLint({ cwd: process.cwd(), fix })
	const [result] = await eslint.lintText(code, { filePath: "src/example.tsx" })
	return result
}

const ruleMessages = async (code: string) => {
	const result = await lint(code)
	return result.messages.filter((message) => message.ruleId === "porphyra/logical-direction")
}

describe("logicalClass", () => {
	it.each([
		["ml-2", "ms-2"],
		["mr-auto", "me-auto"],
		["pl-8", "ps-8"],
		["pr-[3px]", "pe-[3px]"],
		["-ml-1", "-ms-1"],
		["scroll-mr-4", "scroll-me-4"],
		["left-4", "start-4"],
		["right-1/2", "end-1/2"],
		["text-left", "text-start"],
		["float-right", "float-end"],
		["border-l", "border-s"],
		["border-r-0", "border-e-0"],
		["rounded-l-md", "rounded-s-md"],
		["rounded-tl", "rounded-ss"],
		["rounded-br-lg", "rounded-ee-lg"],
		["md:hover:pl-2", "md:hover:ps-2"],
		["[&_svg:not(.x)]:mr-2", "[&_svg:not(.x)]:me-2"],
		["!ml-2", "!ms-2"],
		["ml-2!", "ms-2!"],
	])("maps %s to %s", (physical, logical) => {
		expect(logicalClass(physical)).toBe(logical)
	})

	it.each([
		"ms-2",
		"px-4",
		"inset-x-0",
		"text-center",
		"border-t",
		"rounded-md",
		"translate-x-1",
		"leading-tight",
	])("leaves %s alone", (token) => {
		expect(logicalClass(token)).toBeNull()
	})
})

describe("logical-direction", () => {
	it("rejects physical classes in className strings", async () => {
		const messages = await ruleMessages('const view = <div className="flex pr-9 text-left" />')

		expect(messages.map((message) => message.message)).toEqual([
			"Use logical direction 'pe-9' instead of 'pr-9' so the layout mirrors in right-to-left locales.",
			"Use logical direction 'text-start' instead of 'text-left' so the layout mirrors in right-to-left locales.",
		])
	})

	it("rejects physical classes in class helper calls and their branches", async () => {
		const messages = await ruleMessages(
			'const classes = cn("flex", isOpen ? "ml-2" : "mr-2", { "border-l": active }, [`left-0 ${size}`])',
		)

		expect(messages).toHaveLength(4)
	})

	it("rejects physical classes in cva variants", async () => {
		const messages = await ruleMessages(
			'const button = cva("inline-flex", { variants: { inset: { true: "pl-8" } } })',
		)

		expect(messages).toHaveLength(1)
	})

	it("rejects physical style properties and values", async () => {
		const messages = await ruleMessages(
			'const view = <div style={{ marginLeft: 4, right: 0, textAlign: "left", top: 0 }} />',
		)

		expect(messages.map((message) => message.message)).toEqual([
			"Use logical style property 'marginInlineStart' instead of 'marginLeft' so the layout mirrors in right-to-left locales.",
			"Use logical style property 'insetInlineEnd' instead of 'right' so the layout mirrors in right-to-left locales.",
			"Use logical value 'start' for 'textAlign' instead of 'left' so the layout mirrors in right-to-left locales.",
		])
	})

	it("ignores direction words in ordinary strings and props", async () => {
		const messages = await ruleMessages(
			'const label = "left-4"\nconst view = <Popover side="right" align="left" className="ms-2 text-start" />',
		)

		expect(messages).toEqual([])
	})

	it("fixes physical classes and style properties", async () => {
		const result = await lint(
			'const view = <div className={cn("pl-2 hover:mr-4", "text-right")} style={{ paddingLeft: 2 }} />',
			true,
		)

		expect(result.output).toBe(
			'const view = <div className={cn("ps-2 hover:me-4", "text-end")} style={{ paddingInlineStart: 2 }} />',
		)
	})

	it("allows an opt-out with a described reason", async () => {
		const result = await lint(
			"// eslint-disable-next-line porphyra/logical-direction -- media scrubber is physically left-to-right\n" +
				'const view = <div className="left-0" />',
		)

		expect(result.messages).toEqual([])
	})

	it("rejects an opt-out without a reason", async () => {
		const result = await lint(
			"// eslint-disable-next-line porphyra/logical-direction\n" +
				'const view = <div className="left-0" />',
		)

		expect(result.messages.map((message) => message.ruleId)).toEqual([
			"@eslint-community/eslint-comments/require-description",
		])
	})
})
