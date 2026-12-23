import { Badge } from "@/components/ui/badge"
import { Localized } from "@/localization"
import type { AudienceBadgeProps } from "./types"

/** Marks series that are not just one campus's own. */
export function AudienceBadge({ series }: AudienceBadgeProps) {
	if (!series.churchSeriesId && !series.isChurchWide) return null
	return (
		<Badge variant="secondary">
			<Localized str={series.isChurchWide ? "series.wholeChurch" : "series.everyCampus"} />
		</Badge>
	)
}
