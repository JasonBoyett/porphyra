import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { addPending, removeSlot, updateLinked } from "../template-sync"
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
	if (previous && previous.sessions[0].id !== input.sessions[0].id)
		throw new Error("The main session cannot be removed")
	const id = input.id ?? crypto.randomUUID()
	const template = {
		id,
		name: input.name.trim(),
		revision: (previous?.revision ?? 0) + 1,
		sessions: input.sessions.map((slot) => ({ ...slot, id: slot.id ?? crypto.randomUUID() })),
		shifts: (input.shifts ?? []).map((shift) => ({
			...shift,
			id: shift.id ?? crypto.randomUUID(),
		})),
	}
	templates[id] = template
	if (previous) {
		for (const old of previous.sessions) {
			const next = template.sessions.find((slot) => slot.id === old.id)
			if (!next) {
				removeSlot(old.id!, input.removeSessionIds ?? [], input.cancelScheduledSessionIds ?? [])
				continue
			}
			const retimed =
				next.localStart !== old.localStart ||
				next.dayOffset !== old.dayOffset ||
				next.durationMinutes !== old.durationMinutes
			const changed =
				retimed ||
				next.name !== old.name ||
				next.isPublic !== old.isPublic ||
				JSON.stringify(next.teams) !== JSON.stringify(old.teams)
			if (changed && input.updateUpcoming) updateLinked(next, retimed, old)
		}
		for (const slot of template.sessions)
			if (!previous.sessions.some((old) => old.id === slot.id)) addPending(id, slot)
	}
	for (const series of Object.values(mockDatabase.recurringEvents)) {
		if (series.sessionTemplateId !== id) continue
		series.startsAt = template.sessions[0].localStart
		series.durationMinutes = template.sessions[0].durationMinutes
	}
	return template
}
