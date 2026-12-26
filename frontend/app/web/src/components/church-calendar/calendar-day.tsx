import type { ComponentProps } from "react"
import { CalendarDayButton } from "@/components/ui/calendar"
import { ComputedText } from "@/localization"

/** A day cell, with its number marked as computed text. */
export function CalendarDay({ children, ...props }: ComponentProps<typeof CalendarDayButton>) {
	return (
		<CalendarDayButton {...props}>
			<ComputedText value={String(children)} />
		</CalendarDayButton>
	)
}
