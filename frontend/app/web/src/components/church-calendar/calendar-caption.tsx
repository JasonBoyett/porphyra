import type { HTMLAttributes } from "react"
import { ComputedText } from "@/localization"

/** The month and year heading, formatted for the active locale. */
export function CalendarCaption({ children, ...props }: HTMLAttributes<HTMLSpanElement>) {
	return (
		<span {...props}>
			<ComputedText value={String(children)} />
		</span>
	)
}
