import type { WallClockDateTime } from "@porphyra/frontend/api/types"

const formatterFor = (timeZone: string) =>
	new Intl.DateTimeFormat("en-CA", {
		day: "2-digit",
		hour: "2-digit",
		hourCycle: "h23",
		minute: "2-digit",
		month: "2-digit",
		second: "2-digit",
		timeZone,
		year: "numeric",
	})

const localKey = (date: Date, formatter: Intl.DateTimeFormat) => {
	const parts = formatter.formatToParts(date)
	const value = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((part) => part.type === type)?.value ?? ""
	return `${value("year")}-${value("month")}-${value("day")}T${value("hour")}:${value("minute")}:${value("second")}`
}

const normalizedLocal = (local: string) => {
	const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(local)
	if (match === null) throw new Error(`Invalid mock wall-clock value: ${local}`)
	return {
		key: `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6] ?? "00"}`,
		utcGuess: Date.UTC(
			Number(match[1]),
			Number(match[2]) - 1,
			Number(match[3]),
			Number(match[4]),
			Number(match[5]),
			Number(match[6] ?? "0"),
		),
	}
}

/** Simulates backend wall-clock resolution for generated API mocks. */
export const resolveMockWallClock = (value: WallClockDateTime, timeZone: string): string => {
	const local = normalizedLocal(value.local)
	const candidates: number[] = []
	const formatter = formatterFor(timeZone)

	for (let offsetMinutes = -26 * 60; offsetMinutes <= 26 * 60; offsetMinutes += 15) {
		const candidate = local.utcGuess + offsetMinutes * 60_000
		if (localKey(new Date(candidate), formatter) === local.key) candidates.push(candidate)
	}

	if (candidates.length === 0) throw new Error(`Mock local time does not exist in ${timeZone}.`)
	if (candidates.length > 1 && value.disambiguation == null) {
		throw new Error(`Mock local time is ambiguous in ${timeZone}.`)
	}

	const instant =
		value.disambiguation === "later" ? Math.max(...candidates) : Math.min(...candidates)
	return new Date(instant).toISOString()
}
