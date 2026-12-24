import { Badge } from "@/components/ui/badge"
import { Localized } from "@/localization"
import type { PlannedCalendarEntry } from "./types"

const statusKey = (entry: PlannedCalendarEntry) => {
	if (entry.status === "draft") return "planning.draft"
	return entry.isFullyStaffed ? "planning.ready" : "planning.needsVolunteers"
}

export function PlannedStatusBadge({ entry }: { entry: PlannedCalendarEntry }) {
	return (
		<Badge variant={entry.status === "draft" || entry.isFullyStaffed ? "secondary" : "outline"}>
			<Localized str={statusKey(entry)} />
		</Badge>
	)
}
