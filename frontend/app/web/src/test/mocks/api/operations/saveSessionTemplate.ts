import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { mockOperation as permissions } from "./getChurchPermissions"

export const mockOperation: ApiClientTransport["saveSessionTemplate"] = async (input) => {
	const access = await permissions({ church_id: input.church_id })
	if (!access.permissions.includes("events.manage")) throw new Error("Cannot edit shared templates")
	const templates = (mockDatabase.sessionTemplates[input.church_id] ??= {})
	const previous = input.id ? templates[input.id] : undefined
	if (input.id && (!previous || previous.revision !== input.expectedRevision))
		throw new Error("Stale template")
	if (
		!input.name.trim() ||
		!input.sessions.length ||
		input.sessions[0].dayOffset !== 0 ||
		input.sessions.some((slot) => !slot.name.trim())
	)
		throw new Error("Invalid template")
	if (
		previous &&
		(previous.sessions.length !== input.sessions.length ||
			previous.sessions.some((item, i) => item.id !== input.sessions[i].id))
	)
		throw new Error("Review session changes")
	const id = input.id ?? crypto.randomUUID()
	const template = {
		id,
		name: input.name.trim(),
		revision: (previous?.revision ?? 0) + 1,
		sessions: input.sessions.map((slot) => ({ ...slot, id: slot.id ?? crypto.randomUUID() })),
	}
	templates[id] = template
	for (const series of Object.values(mockDatabase.recurringEvents)) {
		if (series.sessionTemplateId !== id) continue
		series.startsAt = template.sessions[0].localStart
		series.durationMinutes = template.sessions[0].durationMinutes
	}
	return template
}
