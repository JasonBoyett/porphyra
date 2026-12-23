const pad = (value: number) => String(value).padStart(2, "0")

const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/
const monthPattern = /^(\d{4})-(\d{2})$/

/** `YYYY-MM-DD` for the device-local calendar day of a grid date. */
export const dayKeyOf = (date: Date) =>
	`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** `YYYY-MM` for the device-local month of a grid date. */
export const monthKeyOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`

export const isDayKey = (value: unknown): value is string => {
	if (typeof value !== "string") return false
	const match = dayPattern.exec(value)
	if (!match) return false
	const date = parseDayKey(value)
	return dayKeyOf(date) === value
}

export const isMonthKey = (value: unknown): value is string => {
	if (typeof value !== "string") return false
	const match = monthPattern.exec(value)
	return match !== null && Number(match[2]) >= 1 && Number(match[2]) <= 12
}

/** Local midnight on the given day, so a grid date compares equal to it. */
export const parseDayKey = (key: string) => {
	const [year, month, day] = key.split("-").map(Number)
	return new Date(year, month - 1, day)
}

export const parseMonthKey = (key: string) => {
	const [year, month] = key.split("-").map(Number)
	return new Date(year, month - 1, 1)
}

/**
 * The instants to request for a month. The grid shows a few days of the
 * neighboring months, and a campus zone can shift an event's local day, so the
 * window runs a week past each edge.
 */
export const monthRequestRange = (month: string) => {
	const first = parseMonthKey(month)
	const start = new Date(first.getFullYear(), first.getMonth(), 1 - 7)
	const end = new Date(first.getFullYear(), first.getMonth() + 1, 7, 23, 59, 59)

	return { range_start: start.toISOString(), range_end: end.toISOString() }
}

/** The first day of the week for a locale, as react-day-picker numbers it (0 is Sunday). */
export const weekStartsOn = (locale: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 => {
	try {
		const info = new Intl.Locale(locale) as Intl.Locale & {
			getWeekInfo?: () => { firstDay: number }
			weekInfo?: { firstDay: number }
		}
		const firstDay = info.getWeekInfo?.().firstDay ?? info.weekInfo?.firstDay ?? 7
		return (firstDay % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6
	} catch {
		return 0
	}
}
