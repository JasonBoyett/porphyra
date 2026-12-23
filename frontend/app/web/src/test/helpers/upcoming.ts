const pad = (value: number) => String(value).padStart(2, "0")

/**
 * Wall-clock `YYYY-MM-DDTHH:00` several days after today, at a fixed hour.
 * Use for events that must stay upcoming no matter when the suite runs.
 */
export const upcomingLocalDateTime = (days: number, hour: number) => {
	const date = new Date()
	date.setDate(date.getDate() + days)
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(hour)}:00`
}
