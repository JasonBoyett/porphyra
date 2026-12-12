import tseslint from "typescript-eslint"
import eslintComments from "@eslint-community/eslint-plugin-eslint-comments"
import reactHooks from "eslint-plugin-react-hooks"

import { logicalDirection } from "./eslint-rules/logical-direction.mjs"
import { noStaticComputedText } from "./eslint-rules/no-static-computed-text.mjs"

export default tseslint.config(
	{
		ignores: ["dist/**", "e2e/goldens/**", "test-results/**", "src/routeTree.gen.ts"],
	},
	{
		files: ["src/**/*.{ts,tsx}"],
		languageOptions: {
			parser: tseslint.parser,
		},
		linterOptions: {
			reportUnusedDisableDirectives: "error",
		},
		plugins: {
			"@eslint-community/eslint-comments": eslintComments,
			"react-hooks": reactHooks,
			porphyra: {
				rules: {
					"logical-direction": logicalDirection,
					"no-static-computed-text": noStaticComputedText,
				},
			},
		},
		rules: {
			"@eslint-community/eslint-comments/require-description": "error",
			"porphyra/logical-direction": "error",
			"porphyra/no-static-computed-text": "error",
			"react-hooks/exhaustive-deps": "error",
			"react-hooks/no-deriving-state-in-effects": "error",
			"react-hooks/rules-of-hooks": "error",
			"react-hooks/set-state-in-effect": "error",
		},
	},
	{
		files: ["src/**/*.{ts,tsx}"],
		ignores: ["src/app-dependencies.ts"],
		plugins: { "@typescript-eslint": tseslint.plugin },
		rules: {
			"@typescript-eslint/no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["@/api/client", "**/api/client", "**/api/client.ts"],
							allowTypeImports: true,
							message:
								"Use the API client injected through route context or props. Only app-dependencies.ts may import the production client.",
						},
					],
				},
			],
		},
	},
)
