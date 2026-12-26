import type { ApiClientTransport } from "@/api/client-types"
import { followChurchSeries } from "../church-series"
import { mockDatabase } from "../database"
import { mockOperation as permissions } from "./getChurchPermissions"

export const mockOperation: ApiClientTransport["saveChurchSeries"] = async (input) => {
	const access = await permissions({ church_id: input.church_id })
	if (!access.permissions.includes("events.manage")) throw new Error("Cannot manage church series")
	const all = (mockDatabase.churchSeries ??= {})
	const previous = input.id ? all[input.id] : undefined
	if (input.id && (!previous || previous.revision !== input.expectedRevision))
		throw new Error("This series has changed. Refresh before saving.")
	const { church_id: churchId, expectedRevision: _expected, ...fields } = input
	const series = {
		...structuredClone(fields),
		id: input.id ?? crypto.randomUUID(),
		revision: (previous?.revision ?? 0) + 1,
		churchId,
	}
	all[series.id] = series
	const { churchId: _church, ...response } = series
	for (const campus of Object.values(mockDatabase.campuses))
		if (campus.churchId === churchId) followChurchSeries(response, campus.id)
	return response
}
