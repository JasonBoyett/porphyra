import type { ApiOperationResponse } from "@porphyra/frontend/api/types"
import { mockDatabase } from "./database"

type ChurchSeries = ApiOperationResponse<"saveChurchSeries">

/** Create or refresh a campus's copy of a series the church owns. */
export function followChurchSeries(churchSeries: ChurchSeries, campusId: string) {
	const existing = Object.values(mockDatabase.recurringEvents).find(
		(series) => series.churchSeriesId === churchSeries.id && series.campusId === campusId,
	)
	const id = existing?.id ?? crypto.randomUUID()
	const { id: churchSeriesId, revision: _revision, ...fields } = churchSeries
	const templateId = existing?.hasOwnTemplate
		? existing.sessionTemplateId
		: fields.sessionTemplateId
	const template = templateId
		? Object.values(mockDatabase.sessionTemplates)
				.flatMap((templates) => Object.values(templates))
				.find((item) => item.id === templateId)
		: undefined
	mockDatabase.recurringEvents[id] = {
		...structuredClone(fields),
		startsAt: template?.sessions[0].localStart ?? fields.startsAt,
		sessionTemplateId: templateId,
		hasOwnTemplate: existing?.hasOwnTemplate ?? false,
		id,
		campusId,
		churchSeriesId,
		isChurchWide: false,
		revision: existing ? existing.revision + 1 : 1,
		timeZone: mockDatabase.campuses[campusId].location.timeZone,
		upcoming: [],
		needsCustomization: false,
		urgency: null,
	}
}
