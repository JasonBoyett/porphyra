/**
 * Resolves cron-scheduled seed events into concrete dates, mirroring
 * `server/api/app/seed/schedule.py` so mocks and the development API agree.
 */
import { CronExpressionParser } from "cron-parser"

export type SeedEventSchedule = {
	cron: string
	durationMinutes: number
	/** 0 is the next occurrence after now, -1 the one before it, 1 the one after. */
	occurrence?: number
}

export type SeedEventTimes = {
	startsAt: Date
	endsAt: Date
}

const MINUTE_MS = 60_000

/** Evaluate the cron in the campus's local time so daylight saving is respected. */
export const resolveSeedEventTimes = (
	schedule: SeedEventSchedule,
	timeZone: string,
	now: Date = new Date(),
): SeedEventTimes => {
	const occurrence = schedule.occurrence ?? 0
	const parse = (currentDate: Date) =>
		CronExpressionParser.parse(schedule.cron, { currentDate, tz: timeZone })

	let startsAt = parse(now).next().toDate()
	for (let step = 0; step < Math.abs(occurrence); step++) {
		const expression = parse(startsAt)
		startsAt = (occurrence > 0 ? expression.next() : expression.prev()).toDate()
	}

	return {
		startsAt,
		endsAt: new Date(startsAt.getTime() + schedule.durationMinutes * MINUTE_MS),
	}
}

export const seedCallTime = (
	times: SeedEventTimes,
	offsetMinutes: number | null,
): string | null => {
	if (offsetMinutes === null) return null

	return new Date(times.startsAt.getTime() + offsetMinutes * MINUTE_MS).toISOString()
}
