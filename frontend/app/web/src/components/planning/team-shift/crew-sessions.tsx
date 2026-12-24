import { useId } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { ComputedText, Localized, useTranslation } from "@/localization"
import { sessionsByDay } from "../event-sessions/layout"
import { sessionDay, sessionTime } from "../event-sessions/session-times"
import type { CrewSessionsProps } from "./types"
import { useCrewLabel } from "./use-crew-label"

/** Ticks for the sessions one crew serves together. */
export function CrewSessions({
	plan,
	teamName,
	crew,
	otherCrews,
	openSessionId,
	isLocked,
	dayLabel,
	onToggle,
}: CrewSessionsProps) {
	const { activeLocale } = useTranslation()
	const crewLabel = useCrewLabel()
	const id = useId()
	const served = crew?.sessionIds ?? [openSessionId]

	return (
		<div className="flex flex-col gap-4">
			{sessionsByDay(plan).map(({ dayOffset, sessions }) => (
				<div className="flex flex-col gap-1" key={dayOffset}>
					<p className="text-sm text-muted-foreground">
						<ComputedText
							value={dayLabel?.(dayOffset) ?? sessionDay(sessions[0], plan, activeLocale)}
						/>
					</p>
					{sessions.map((session) => {
						const also = otherCrews.filter((other) => other.sessionIds.includes(session.id))
						return (
							<label
								className="flex min-h-11 cursor-pointer items-center gap-3 has-disabled:cursor-default"
								htmlFor={`${id}-${session.id}`}
								key={session.id}
							>
								<Checkbox
									checked={served.includes(session.id)}
									disabled={session.id === openSessionId || isLocked?.(session)}
									id={`${id}-${session.id}`}
									onCheckedChange={() => onToggle(session.id)}
								/>
								<span className="flex flex-col">
									<ComputedText
										value={`${sessionTime(session, plan, activeLocale)} ${session.name}`}
									/>
									{also.map((other) => (
										<span className="text-sm text-muted-foreground" key={other.id}>
											<Localized
												str="crews.alsoThere"
												values={{ crew: crewLabel(other.name, teamName) }}
											/>
										</span>
									))}
								</span>
							</label>
						)
					})}
				</div>
			))}
		</div>
	)
}
