import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Localized } from "@/localization"
import type { CalendarUrgencyBadgeProps } from "./types"

export function CalendarUrgencyBadge({ urgency }: CalendarUrgencyBadgeProps) {
	const isSevere = urgency === "severe"
	const Icon = isSevere ? CircleAlertIcon : TriangleAlertIcon

	return (
		<Badge variant={isSevere ? "destructive" : "outline"}>
			<Icon aria-hidden="true" />
			<Localized str={isSevere ? "churchCalendar.severe" : "churchCalendar.warning"} />
		</Badge>
	)
}
