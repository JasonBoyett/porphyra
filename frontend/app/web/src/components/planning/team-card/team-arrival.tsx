import { Clock3 } from "lucide-react"

import { Localized, useTranslation } from "@/localization"
import { teamStart } from "../event-sessions/team-start"
import { crewCallTimes } from "./crew-call-times"
import { DailyCallTimes } from "./daily-call-times"
import type { TeamArrivalProps } from "./types"

/** When a team is due: one time, or one for each day its crew serves. */
export function TeamArrival({ event, team }: TeamArrivalProps) {
	const { activeLocale } = useTranslation()
	const session = event.sessions?.find((item) => item.id === team.sessionId)
	const callTimes = crewCallTimes(event, team)
	if (callTimes.length > 1) {
		return (
			<DailyCallTimes
				callTimes={callTimes}
				timeZone={event.timeZone}
				viewedDay={session?.dayOffset}
			/>
		)
	}

	const format = (at: string) =>
		new Intl.DateTimeFormat(activeLocale, {
			hour: "numeric",
			minute: "2-digit",
			timeZone: event.timeZone,
		}).format(new Date(at))
	// A crew arrives once a day, which may be before the session being viewed.
	const arrivesAt = team.arrivesAt ?? team.callTime
	const arrivesAtStart = arrivesAt === null || arrivesAt === session?.startsAt

	return (
		<p
			className={`mt-2 flex items-center gap-1 text-sm font-bold ${arrivesAtStart ? "text-muted-foreground" : "text-primary"}`}
		>
			<Clock3 aria-hidden="true" size={15} />
			{arrivesAtStart ? (
				<Localized
					str={(event.sessions?.length ?? 0) > 1 ? "sessions.startsAt" : "planning.eventStartsAt"}
					values={{ time: format(teamStart(event, team)) }}
				/>
			) : (
				<Localized str="blocks.arrives" values={{ time: format(arrivesAt) }} />
			)}
		</p>
	)
}
