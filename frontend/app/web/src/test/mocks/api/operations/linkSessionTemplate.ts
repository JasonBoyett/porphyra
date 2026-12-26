import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { mockOperation as permissions } from "./getChurchPermissions"

export const mockOperation: ApiClientTransport["linkSessionTemplate"] = async (input) => {
	const series = mockDatabase.recurringEvents[input.series_id]
	const churchId = mockDatabase.campuses[series.campusId].churchId
	const access = await permissions({ church_id: churchId })
	if (
		!access.permissions.includes("events.manage") &&
		!access.campuses[series.campusId]?.permissions.includes("events.manage")
	)
		throw new Error("Cannot edit this series")
	if (input.templateId) {
		const template = mockDatabase.sessionTemplates[churchId]?.[input.templateId]
		if (!template) throw new Error("Template unavailable")
		series.startsAt = template.sessions[0].localStart
		series.durationMinutes = template.sessions[0].durationMinutes
	}
	series.sessionTemplateId = input.templateId
	if (series.churchSeriesId) {
		const followed = mockDatabase.churchSeries?.[series.churchSeriesId]
		series.hasOwnTemplate = input.templateId !== (followed?.sessionTemplateId ?? null)
	}
	return { templateId: input.templateId }
}
