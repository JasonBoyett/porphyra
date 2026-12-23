import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Localized } from "@/localization"
import type { UrgencyBadgeProps } from "./types"

export function UrgencyBadge({ series }: UrgencyBadgeProps) {
	const { urgency, reminderDays, severeDays } = series
	if (!urgency) return null

	const severe = urgency === "severe"
	const Icon = severe ? CircleAlertIcon : TriangleAlertIcon
	const threshold = severe ? severeDays : reminderDays

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Badge variant={severe ? "destructive" : "outline"} tabIndex={0} className="cursor-help">
					<Icon aria-hidden="true" />
					<Localized str={severe ? "series.severe" : "series.warning"} />
				</Badge>
			</TooltipTrigger>
			<TooltipContent className="max-w-64" sideOffset={6}>
				<Localized str="series.urgencyHelp" pluralize values={{ count: threshold }} />
			</TooltipContent>
		</Tooltip>
	)
}
