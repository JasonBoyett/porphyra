import { describe, expect, it } from "vitest"

import { isOnlyOneThatDay, openingSession, sessionsByDay, suggestedCloneTime } from "../layout"

// Pure layout: nothing here reads the clock, so these fixed dates never go stale.
const session = (id: string, dayOffset: number, localStart: string, isPending = false) => ({
	id,
	name: id,
	dayOffset,
	localStart: `${localStart}:00`,
	durationMinutes: 75,
	isPublic: false,
	isPending,
	startsAt: `2027-01-0${3 + dayOffset}T${localStart}:00Z`,
	endsAt: null,
})

const soundCheck = session("sound", -2, "19:00")
const early = session("early", 0, "09:30")
const late = session("late", 0, "11:00")
const lunch = session("lunch", 0, "12:45")
const five = session("five", 0, "17:00")
const seven = session("seven", 0, "19:00")
const event = {
	sessions: [seven, lunch, early, soundCheck, five, late],
	shifts: [
		{ id: "am", name: "Morning", sessionIds: ["sound", "early", "late"], teamIds: ["band"] },
		{ id: "pm", name: "Evening", sessionIds: ["sound", "five", "seven"], teamIds: [] },
	],
}
describe("session layout", () => {
	it("lists each day in order, with its sessions by time", () => {
		const days = sessionsByDay(event).map((day) => [
			day.dayOffset,
			day.sessions.map((item) => item.id),
		])
		expect(days).toEqual([
			[-2, ["sound"]],
			[0, ["early", "late", "lunch", "five", "seven"]],
		])
	})

	it("suggests a clone after everything the same people already serve", () => {
		expect(suggestedCloneTime(event, early)).toBe("12:30")
		expect(suggestedCloneTime({ sessions: [early] }, early)).toBe("11:00")
		expect(
			suggestedCloneTime({ sessions: [session("x", 0, "23:00")] }, session("x", 0, "23:00")),
		).toBe("23:45")
	})

	it("opens with the earliest confirmed session on the event day", () => {
		expect(openingSession(event)?.id).toBe("early")
		const unconfirmed = session("dawn", 0, "07:00", true)
		expect(openingSession({ sessions: [unconfirmed, late, soundCheck] })?.id).toBe("late")
	})

	it("protects only the last session on the event day", () => {
		expect(isOnlyOneThatDay(event, early)).toBe(false)
		expect(isOnlyOneThatDay({ sessions: [early, soundCheck] }, early)).toBe(true)
		expect(isOnlyOneThatDay({ sessions: [early, soundCheck] }, soundCheck)).toBe(false)
	})
})
