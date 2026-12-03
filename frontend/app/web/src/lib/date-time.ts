type ZonedDateTimeParts = {
	day: number
	hour: number
	minute: number
	month: number
	year: number
}

const pad = (part: number) => String(part).padStart(2, "0")

const zonedDateTimeParts = (date: Date, timeZone: string): ZonedDateTimeParts => {
	const parts = new Intl.DateTimeFormat("en-US", {
		day: "2-digit",
		hour: "2-digit",
		hourCycle: "h23",
		minute: "2-digit",
		month: "2-digit",
		timeZone,
		year: "numeric",
	}).formatToParts(date)
	const value = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((part) => part.type === type)?.value)

	return {
		day: value("day"),
		hour: value("hour"),
		minute: value("minute"),
		month: value("month"),
		year: value("year"),
	}
}

export const datePartInTimeZone = (date: Date, timeZone: string) => {
	const parts = zonedDateTimeParts(date, timeZone)
	return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`
}

export const timePartInTimeZone = (value: string | null, timeZone: string) => {
	if (value === null) return ""
	const parts = zonedDateTimeParts(new Date(value), timeZone)
	return `${pad(parts.hour)}:${pad(parts.minute)}`
}

export const dateTimeLocalValue = (value: string | null | undefined, timeZone: string) => {
	if (value === null || value === undefined) return ""
	const date = new Date(value)
	return `${datePartInTimeZone(date, timeZone)}T${timePartInTimeZone(value, timeZone)}`
}

export type DateTimeDisplayContext = {
	attendanceMode?: "in-person" | "online"
	deviceTimeZone?: string | null
	eventTimeZone: string
	includeDate?: boolean
	instant: string
	locale?: string
}

export type FormattedDateTimeDisplay = {
	dateTime: string
	primary: string
	secondary: string | null
}

const validTimeZone = (candidate: string | null | undefined, fallback: string) => {
	if (candidate === null || candidate === undefined || candidate === "") return fallback
	try {
		new Intl.DateTimeFormat("en", { timeZone: candidate }).format()
		return candidate
	} catch {
		return fallback
	}
}

export const deviceTimeZone = (fallback: string) => {
	try {
		return validTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone, fallback)
	} catch {
		return fallback
	}
}

const localComparisonKey = (instant: Date, timeZone: string) =>
	new Intl.DateTimeFormat("en-CA", {
		day: "2-digit",
		hour: "2-digit",
		hourCycle: "h23",
		minute: "2-digit",
		month: "2-digit",
		timeZone,
		year: "numeric",
	}).format(instant)

const calendarDateKey = (instant: Date, timeZone: string) =>
	new Intl.DateTimeFormat("en-CA", {
		day: "2-digit",
		month: "2-digit",
		timeZone,
		year: "numeric",
	}).format(instant)

const formatDisplayValue = (
	instant: Date,
	timeZone: string,
	locale: string | undefined,
	includeDate: boolean,
) =>
	new Intl.DateTimeFormat(locale, {
		...(includeDate ? { day: "numeric", month: "short", year: "numeric" } : {}),
		hour: "numeric",
		minute: "2-digit",
		timeZone,
		timeZoneName: "short",
	}).format(instant)

/** Pure event/device-zone presentation policy shared by volunteer date-time UI. */
export const formatDateTimeDisplay = ({
	attendanceMode = "in-person",
	deviceTimeZone: requestedDeviceTimeZone,
	eventTimeZone,
	includeDate = true,
	instant: instantValue,
	locale,
}: DateTimeDisplayContext): FormattedDateTimeDisplay => {
	const instant = new Date(instantValue)
	const safeEventTimeZone = validTimeZone(eventTimeZone, "UTC")
	const safeDeviceTimeZone = validTimeZone(requestedDeviceTimeZone, safeEventTimeZone)
	const primaryTimeZone = attendanceMode === "online" ? safeDeviceTimeZone : safeEventTimeZone
	const secondaryTimeZone = attendanceMode === "online" ? safeEventTimeZone : safeDeviceTimeZone
	const primary = formatDisplayValue(instant, primaryTimeZone, locale, includeDate)

	if (
		primaryTimeZone === secondaryTimeZone ||
		localComparisonKey(instant, primaryTimeZone) === localComparisonKey(instant, secondaryTimeZone)
	) {
		return { dateTime: instant.toISOString(), primary, secondary: null }
	}

	const crossesDate =
		calendarDateKey(instant, primaryTimeZone) !== calendarDateKey(instant, secondaryTimeZone)
	return {
		dateTime: instant.toISOString(),
		primary,
		secondary: formatDisplayValue(instant, secondaryTimeZone, locale, crossesDate),
	}
}
