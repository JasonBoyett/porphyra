import { afterEach, expect, test } from "vitest"
import { upcomingLocalDateTime } from "../../../../helpers/upcoming"
import { mockDatabase, resetMockDatabase } from "../../database"
import { mockOperation as createCampus } from "../createCampus"
import { mockOperation as saveChurchSeries } from "../saveChurchSeries"

afterEach(resetMockDatabase)

test("a church series reaches every campus, including new ones", async () => {
	const churchId = Object.values(mockDatabase.campuses)[0].churchId
	const series = await saveChurchSeries({
		church_id: churchId,
		title: "Sunday service",
		description: "",
		startDate: upcomingLocalDateTime(7, 10).slice(0, 10),
		startsAt: "10:00",
		recurrence: { freq: "WEEKLY", interval: 1 },
		teams: [],
		isActive: true,
		reminderDays: 7,
		severeDays: 3,
		visibilityDays: 30,
	})
	const campus = await createCampus({
		church_id: churchId,
		name: "Lakeside",
		campusType: "online",
		timeZone: "UTC",
		recurringServices: [],
	})

	const following = Object.values(mockDatabase.recurringEvents)
		.filter((item) => item.churchSeriesId === series.id)
		.map((item) => item.campusId)
	const campuses = Object.values(mockDatabase.campuses)
		.filter((item) => item.churchId === churchId)
		.map((item) => item.id)
	expect(following.sort()).toEqual(campuses.sort())
	expect(following).toContain(campus.id)
})
