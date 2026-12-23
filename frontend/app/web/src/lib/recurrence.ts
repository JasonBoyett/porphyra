import { RRule } from "rrule"
import type { SeriesInput } from "@porphyra/frontend/api/types"

export const weekdays = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const

// Floating calendar values: apply the campus zone only after expanding the rule.
export function calendarRule({
	recurrence,
	startDate,
	startsAt,
}: Pick<SeriesInput, "recurrence" | "startDate" | "startsAt">) {
	const byweekday = recurrence.byday?.map((day) => {
		const code = weekdays.find((code) => day.endsWith(code))
		if (!code) throw new Error("Invalid weekday")
		return day.length === 2 ? RRule[code] : RRule[code].nth(Number(day.slice(0, -2)))
	})
	return new RRule({
		dtstart: new Date(`${startDate}T${startsAt}Z`),
		freq: RRule[recurrence.freq],
		interval: recurrence.interval,
		byweekday: byweekday?.length ? byweekday : undefined,
		count: recurrence.count ?? null,
		until: recurrence.until ? new Date(`${recurrence.until}T23:59:59Z`) : null,
	})
}
