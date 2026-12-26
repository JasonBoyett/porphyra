import type { ThHTMLAttributes } from "react"
import { ComputedText } from "@/localization"

/** A weekday column heading, formatted for the active locale. */
export function CalendarWeekday({ children, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
	return (
		<th {...props}>
			<ComputedText value={String(children)} />
		</th>
	)
}
