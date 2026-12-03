import { cn } from "cn"
import { deviceTimeZone, formatDateTimeDisplay } from "@/lib/date-time"
import { ComputedText, Localized, useTranslation } from "@/localization"
import type { DateTimeDisplayProps } from "./types"

export const DateTimeDisplay = ({
	attendanceMode,
	className,
	deviceTimeZone: requestedDeviceTimeZone,
	event,
	includeDate,
	value,
}: DateTimeDisplayProps) => {
	const { activeLocale } = useTranslation()
	const display = formatDateTimeDisplay({
		attendanceMode,
		deviceTimeZone: requestedDeviceTimeZone ?? deviceTimeZone(event.timeZone),
		eventTimeZone: event.timeZone,
		includeDate,
		instant: value ?? event.startsAt,
		locale: activeLocale,
	})

	return (
		<span className={cn("inline-flex flex-col", className)}>
			<time dateTime={display.dateTime}>
				<ComputedText value={display.primary} />
			</time>
			{display.secondary === null ? null : (
				<span className="text-muted-foreground text-xs font-normal">
					<Localized str="common.deviceLocalTime" values={{ time: display.secondary }} />
				</span>
			)}
		</span>
	)
}
