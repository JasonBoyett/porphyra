import { Clock3 } from "lucide-react"

import { Localized, useTranslation } from "@/localization"
import type { DailyCallTimesProps } from "./types"

/** One line for each day a crew serves, with the day being viewed standing out. */
export function DailyCallTimes({ callTimes, timeZone, viewedDay }: DailyCallTimesProps) {
	const { activeLocale } = useTranslation()
	const format = (at: string, options: Intl.DateTimeFormatOptions) =>
		new Intl.DateTimeFormat(activeLocale, { ...options, timeZone }).format(new Date(at))

	return (
		<ul className="mt-2 grid gap-1 text-sm font-bold">
			{callTimes.map(({ at, dayOffset, isStart }) => (
				<li
					className={`flex items-center gap-1 ${dayOffset === viewedDay ? "text-primary" : "text-muted-foreground"}`}
					key={dayOffset}
				>
					<Clock3 aria-hidden="true" size={15} />
					<Localized
						str={isStart ? "blocks.startsOn" : "blocks.arrivesOn"}
						values={{
							day: format(at, { weekday: "short" }),
							time: format(at, { hour: "numeric", minute: "2-digit" }),
						}}
					/>
				</li>
			))}
		</ul>
	)
}
