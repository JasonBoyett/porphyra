import type { SeriesResponse } from "@porphyra/frontend/api/types"

export type AudienceBadgeProps = {
	series: Pick<SeriesResponse, "churchSeriesId" | "isChurchWide">
}
