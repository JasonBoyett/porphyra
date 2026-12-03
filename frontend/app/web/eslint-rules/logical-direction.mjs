/**
 * Flags physical (left/right) layout direction in favor of logical (start/end)
 * direction so layouts mirror correctly in right-to-left locales.
 *
 * Checks Tailwind utilities in `className` attributes and class helper calls
 * (`cn`, `cva`, `clsx`, …), and physical properties in JSX `style` objects.
 * A deliberate physical direction requires an explicit, described opt-out:
 *
 *   // eslint-disable-next-line porphyra/logical-direction -- <reason>
 */

const CLASS_ATTRIBUTES = new Set(["className", "class"])
const CLASS_HELPERS = new Set(["cn", "clsx", "cva", "cx", "twMerge", "twJoin", "tv"])

const SIDE = { l: "s", r: "e", left: "start", right: "end" }
const CORNER = { tl: "ss", tr: "se", bl: "es", br: "ee" }

/** Each entry maps a physical utility (without variants) to its logical form. */
const CLASS_REPLACEMENTS = [
	[
		/^(m|p|scroll-m|scroll-p)([lr])-(.+)$/,
		(_, kind, side, value) => `${kind}${SIDE[side]}-${value}`,
	],
	[/^(left|right)-(.+)$/, (_, side, value) => `${SIDE[side]}-${value}`],
	[/^(text|float|clear)-(left|right)$/, (_, kind, side) => `${kind}-${SIDE[side]}`],
	[/^(border|rounded)-([lr])(-.+)?$/, (_, kind, side, rest = "") => `${kind}-${SIDE[side]}${rest}`],
	[/^rounded-(tl|tr|bl|br)(-.+)?$/, (_, corner, rest = "") => `rounded-${CORNER[corner]}${rest}`],
]

const STYLE_PROPERTY_REPLACEMENTS = {
	left: "insetInlineStart",
	right: "insetInlineEnd",
	marginLeft: "marginInlineStart",
	marginRight: "marginInlineEnd",
	paddingLeft: "paddingInlineStart",
	paddingRight: "paddingInlineEnd",
	scrollMarginLeft: "scrollMarginInlineStart",
	scrollMarginRight: "scrollMarginInlineEnd",
	scrollPaddingLeft: "scrollPaddingInlineStart",
	scrollPaddingRight: "scrollPaddingInlineEnd",
	borderLeft: "borderInlineStart",
	borderRight: "borderInlineEnd",
	borderLeftColor: "borderInlineStartColor",
	borderRightColor: "borderInlineEndColor",
	borderLeftStyle: "borderInlineStartStyle",
	borderRightStyle: "borderInlineEndStyle",
	borderLeftWidth: "borderInlineStartWidth",
	borderRightWidth: "borderInlineEndWidth",
	borderTopLeftRadius: "borderStartStartRadius",
	borderTopRightRadius: "borderStartEndRadius",
	borderBottomLeftRadius: "borderEndStartRadius",
	borderBottomRightRadius: "borderEndEndRadius",
}

const STYLE_VALUE_REPLACEMENTS = {
	textAlign: { left: "start", right: "end" },
	float: { left: "inline-start", right: "inline-end" },
	clear: { left: "inline-start", right: "inline-end" },
}

/**
 * Splits a Tailwind class into its variant prefix and utility, ignoring colons
 * inside arbitrary values such as `[&_svg:not(.x)]:ml-2`.
 */
const splitVariants = (token) => {
	let depth = 0
	let utilityStart = 0
	for (let index = 0; index < token.length; index++) {
		const character = token[index]
		if (character === "[" || character === "(") depth++
		else if (character === "]" || character === ")") depth--
		else if (character === ":" && depth === 0) utilityStart = index + 1
	}
	return [token.slice(0, utilityStart), token.slice(utilityStart)]
}

/** Returns the logical replacement for a physical class token, or null. */
export const logicalClass = (token) => {
	const [variants, utility] = splitVariants(token)
	const [, leadingImportant, negative, base, trailingImportant] = /^(!?)(-?)(.*?)(!?)$/.exec(
		utility,
	)

	for (const [pattern, replace] of CLASS_REPLACEMENTS) {
		if (!pattern.test(base)) continue
		const logical = base.replace(pattern, replace)
		return `${variants}${leadingImportant}${negative}${logical}${trailingImportant}`
	}
	return null
}

const propertyName = (property) => {
	if (property.computed) return null
	if (property.key.type === "Identifier") return property.key.name
	if (property.key.type === "Literal" && typeof property.key.value === "string")
		return property.key.value
	return null
}

const stringValue = (node) => {
	if (node.type === "Literal" && typeof node.value === "string") return node.value
	if (node.type === "TemplateLiteral" && node.expressions.length === 0)
		return node.quasis[0].value.cooked
	return null
}

export const logicalDirection = {
	meta: {
		docs: {
			description:
				"require logical (start/end) direction instead of physical (left/right) direction",
		},
		fixable: "code",
		messages: {
			physicalClass:
				"Use logical direction '{{logical}}' instead of '{{physical}}' so the layout mirrors in right-to-left locales.",
			physicalStyleProperty:
				"Use logical style property '{{logical}}' instead of '{{physical}}' so the layout mirrors in right-to-left locales.",
			physicalStyleValue:
				"Use logical value '{{logical}}' for '{{property}}' instead of '{{physical}}' so the layout mirrors in right-to-left locales.",
		},
		schema: [],
		type: "problem",
	},
	create(context) {
		const sourceCode = context.sourceCode

		/** Reports physical classes in a string literal or template quasi. */
		const checkClassText = (node, text, innerStart) => {
			const tokens = text.split(/(\s+)/)
			let changed = false
			const physical = []

			const logicalText = tokens
				.map((token) => {
					if (token.trim() === "") return token
					const logical = logicalClass(token)
					if (logical === null) return token
					physical.push({ physical: token, logical })
					changed = true
					return logical
				})
				.join("")

			if (!changed) return

			const [start, end] = node.range
			const fixRange = [
				start + innerStart,
				end - (sourceCode.getText(node).length - innerStart - text.length),
			]
			const canFix = sourceCode.text.slice(fixRange[0], fixRange[1]) === text

			for (const [index, data] of physical.entries()) {
				context.report({
					data,
					// Apply one fix for the whole string so tokens never conflict.
					fix:
						canFix && index === 0 ? (fixer) => fixer.replaceTextRange(fixRange, logicalText) : null,
					messageId: "physicalClass",
					node,
				})
			}
		}

		const checkClassExpression = (node) => {
			if (!node) return
			switch (node.type) {
				case "Literal":
					if (typeof node.value === "string") checkClassText(node, node.value, 1)
					return
				case "TemplateLiteral":
					for (const quasi of node.quasis) checkClassText(quasi, quasi.value.raw, 1)
					for (const expression of node.expressions) checkClassExpression(expression)
					return
				case "ConditionalExpression":
					checkClassExpression(node.consequent)
					checkClassExpression(node.alternate)
					return
				case "LogicalExpression":
					checkClassExpression(node.right)
					return
				case "ArrayExpression":
					for (const element of node.elements) checkClassExpression(element)
					return
				case "ObjectExpression":
					for (const property of node.properties) {
						if (property.type !== "Property") continue
						if (property.key.type === "Literal") checkClassExpression(property.key)
						checkClassExpression(property.value)
					}
					return
				case "CallExpression":
					checkClassCall(node)
					return
				case "JSXExpressionContainer":
					checkClassExpression(node.expression)
					return
			}
		}

		const checkClassCall = (node) => {
			if (node.callee.type !== "Identifier" || !CLASS_HELPERS.has(node.callee.name)) return
			for (const argument of node.arguments) checkClassExpression(argument)
		}

		const checkStyleExpression = (node) => {
			if (!node) return
			switch (node.type) {
				case "ConditionalExpression":
					checkStyleExpression(node.consequent)
					checkStyleExpression(node.alternate)
					return
				case "LogicalExpression":
					checkStyleExpression(node.right)
					return
				case "ObjectExpression":
					for (const property of node.properties) {
						if (property.type === "Property") checkStyleProperty(property)
					}
					return
			}
		}

		const checkStyleProperty = (property) => {
			const name = propertyName(property)
			if (name === null) return

			const logicalProperty = STYLE_PROPERTY_REPLACEMENTS[name]
			if (logicalProperty) {
				context.report({
					data: { logical: logicalProperty, physical: name },
					fix: property.shorthand
						? null
						: (fixer) => fixer.replaceText(property.key, logicalProperty),
					messageId: "physicalStyleProperty",
					node: property.key,
				})
				return
			}

			const physicalValue = stringValue(property.value)
			const logicalValue = STYLE_VALUE_REPLACEMENTS[name]?.[physicalValue]
			if (logicalValue) {
				context.report({
					data: { logical: logicalValue, physical: physicalValue, property: name },
					fix: (fixer) => fixer.replaceText(property.value, JSON.stringify(logicalValue)),
					messageId: "physicalStyleValue",
					node: property.value,
				})
			}
		}

		return {
			JSXAttribute(node) {
				if (node.name.type !== "JSXIdentifier") return
				if (CLASS_ATTRIBUTES.has(node.name.name)) checkClassExpression(node.value)
				else if (node.name.name === "style" && node.value?.type === "JSXExpressionContainer")
					checkStyleExpression(node.value.expression)
			},
			CallExpression(node) {
				// Calls nested in a className attribute or another class helper are checked by their parent.
				const alreadyChecked = sourceCode
					.getAncestors(node)
					.some(
						(ancestor) =>
							(ancestor.type === "JSXAttribute" && CLASS_ATTRIBUTES.has(ancestor.name.name)) ||
							(ancestor.type === "CallExpression" &&
								ancestor.callee.type === "Identifier" &&
								CLASS_HELPERS.has(ancestor.callee.name)),
					)
				if (!alreadyChecked) checkClassCall(node)
			},
		}
	},
}
