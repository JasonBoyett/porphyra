import { afterEach, expect, test } from "vitest"
import { upcomingLocalDateTime } from "../../../../helpers/upcoming"
import { mockDatabase, resetMockDatabase } from "../../database"
import { mockOperation as createDraft } from "../createCampusEventDraft"
import { mockOperation as getPlanning } from "../getCampusEventPlanning"
import { mockOperation as saveSession } from "../saveCampusEventSession"
import { mockOperation as addTeam } from "../scheduleCampusEventTeam"
import { mockOperation as setup } from "../updateCampusEventDraftStructure"

afterEach(resetMockDatabase)

test("a draft's opening checklist preserves the same team's rehearsal roster", async () => {
	const team = Object.values(mockDatabase.teams)[0]
	const ministry = mockDatabase.ministries[team.ministryId]
	const campus = Object.values(mockDatabase.campuses).find(
		(item) => item.churchId === ministry.churchId,
	)!
	const event = await createDraft({
		churchId: campus.churchId,
		campusId: campus.id,
		title: "Workshop",
		startsAt: { local: upcomingLocalDateTime(14, 10) },
		endsAt: null,
		description: "",
	})
	const input = {
		event_id: event.id,
		ministries: [{ ministryId: ministry.id, teamIds: [team.id] }],
	}
	await setup(input)
	const result = await saveSession({
		event_id: event.id,
		name: "Rehearsal",
		isPublic: false,
		dayOffset: -2,
		localStart: "19:00",
		durationMinutes: 60,
	})
	const rehearsal = result.sessions!.find((item) => item.name === "Rehearsal")!
	const schedule = () => getPlanning({ event_id: event.id })
	const eventMinistry = (await schedule()).ministries[0]
	const request = { event_ministry_id: eventMinistry.id, teamId: team.id, sessionId: rehearsal.id }
	const scheduled = await addTeam(request)
	await expect(addTeam(request)).rejects.toThrow("already scheduled")
	expect((await schedule()).ministries[0].teams).toHaveLength(2)
	await setup({ ...input, ministries: [{ ministryId: ministry.id, teamIds: [] }] })
	await expect(setup({ ...input, ministries: [] })).rejects.toThrow("Another session")
	expect((await schedule()).ministries[0].teams).toMatchObject([
		{ id: scheduled.id, sessionId: rehearsal.id },
	])
})
