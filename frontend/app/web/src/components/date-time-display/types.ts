export type DateTimeDisplayProps = {
	attendanceMode?: "in-person" | "online"
	className?: string
	deviceTimeZone?: string | null
	event: {
		startsAt: string
		timeZone: string
	}
	includeDate?: boolean
	value?: string | null
}
