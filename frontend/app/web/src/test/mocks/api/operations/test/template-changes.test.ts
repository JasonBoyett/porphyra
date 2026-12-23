import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { upcomingLocalDateTime } from "../../../../helpers/upcoming"
import { mockDatabase, resetMockDatabase } from "../../database"
import { mockOperation as createDraft } from "../createCampusEventDraft"
import { mockOperation as confirm } from "../confirmCampusEventSession"
import { mockOperation as remove } from "../deleteCampusEventSession"
import { mockOperation as getPlanning } from "../getCampusEventPlanning"
import { mockOperation as getUsage } from "../getSessionTemplateUsage"
import { mockOperation as saveTemplate } from "../saveSessionTemplate"

afterEach(resetMockDatabase)

const worship = { name: "Worship", localStart: "10:00", dayOffset: 0, isPublic: true }
const noon = { name: "Noon", localStart: "12:00", dayOffset: 0, isPublic: false }

let churchId: string
let eventId: string
let template: Awaited<ReturnType<typeof saveTemplate>>

beforeEach(async () => {
	const campus = Object.values(mockDatabase.campuses)[0]
	churchId = campus.churchId
	template = await saveTemplate({
		church_id: churchId,
		name: "Sunday",
		sessions: [worship],
		updateUpcoming: false,
	})
	const event = await createDraft({
		churchId,
		campusId: campus.id,
		title: "Worship",
		startsAt: { local: upcomingLocalDateTime(14, 10) },
		endsAt: null,
		description: "",
	})
	eventId = event.id
	const saved = mockDatabase.campusEvents[eventId]
	saved.sessionTemplateId = template.id
	const planned = await getPlanning({ event_id: eventId })
	saved.sessions = [{ ...planned.sessions![0], templateSessionId: template.sessions[0].id }]
})

const save = (changes: Partial<Parameters<typeof saveTemplate>[0]>) =>
	saveTemplate({
		church_id: churchId,
		id: template.id,
		expectedRevision: template.revision,
		name: template.name,
		sessions: template.sessions,
		updateUpcoming: false,
		...changes,
	}).then((saved) => (template = saved))

const sessions = async () => (await getPlanning({ event_id: eventId })).sessions!

test("an added session is pending on saved dates until confirmed", async () => {
	await save({ sessions: [...template.sessions, noon] })
	const added = (await sessions()).find((session) => session.name === "Noon")!
	expect(added.isPending).toBe(true)

	await confirm({ event_id: eventId, session_id: added.id })

	expect((await sessions()).find((session) => session.id === added.id)!.isPending).toBe(false)
})

test("a removed session is only deleted from the dates that were chosen", async () => {
	await save({ sessions: [...template.sessions, noon] })
	const usage = await getUsage({ church_id: churchId, template_id: template.id })
	const added = usage.find((item) => item.templateSessionId === template.sessions[1].id)!
	const keep = template.sessions.slice(0, 1)

	await save({ sessions: keep, removeSessionIds: [added.sessionId] })

	expect((await sessions()).map((session) => session.name)).toEqual(["Worship"])
})

test("a future session can be deleted, but not once it has started", async () => {
	await save({ sessions: [...template.sessions, noon] })
	const added = (await sessions()).find((session) => session.name === "Noon")!
	const target = { event_id: eventId, session_id: added.id }

	vi.useFakeTimers({ toFake: ["Date"] })
	vi.setSystemTime(new Date(added.startsAt))
	await expect(remove(target)).rejects.toThrow("Past sessions")
	vi.useRealTimers()

	await remove(target)
	expect((await sessions()).map((session) => session.name)).toEqual(["Worship"])
})

test("an added session brings the teams its template describes", async () => {
	const team = Object.values(mockDatabase.teams)[0]
	const teams = [{ teamId: team.id, roles: { Sound: { count: 2 } } }]

	await save({ sessions: [...template.sessions, { ...noon, teams }] })

	const added = (await sessions()).find((session) => session.name === "Noon")!
	const planned = await getPlanning({ event_id: eventId })
	const serving = planned.ministries
		.flatMap((ministry) => ministry.teams)
		.filter((item) => item.sessionId === added.id)
	expect(serving.map((item) => item.teamId)).toEqual([team.id])
})
