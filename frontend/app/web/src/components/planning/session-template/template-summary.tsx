import { ComputedText, Localized, useTranslation } from "@/localization"
import { SessionList } from "../event-sessions/session-list"
import { listOf } from "../event-sessions/session-times"
import { useCrewLabel } from "../team-shift/use-crew-label"
import { asPlan, toTemplateDraft } from "./template-drafts"
import type { TemplateSummaryProps } from "./types"
import { useDayLabel } from "./use-day-label"

/** A saved template's sessions, with the teams each one needs. */
export function TemplateSummary({ template, church }: TemplateSummaryProps) {
	const dayLabel = useDayLabel()
	const crewLabel = useCrewLabel()
	const { activeLocale } = useTranslation()
	const draft = toTemplateDraft(template)
	const teams = church.ministries.flatMap((ministry) => ministry.teams)

	const teamNames = (key: string) => {
		const slot = draft.slots.find((item) => item.key === key)
		return teams.flatMap((team) =>
			(slot?.teams ?? [])
				.filter((item) => item.teamId === team.id)
				.map((item) => {
					const crew = draft.crews.find((other) => other.id === item.shiftId)
					return crew ? crewLabel(crew.name, team.name) : team.name
				}),
		)
	}

	return (
		<SessionList
			dayLabel={dayLabel}
			details={(session) => {
				const names = teamNames(session.id)
				return (
					<span className="text-sm text-muted-foreground">
						{names.length > 0 ? (
							<ComputedText value={listOf(names, activeLocale)} />
						) : (
							<Localized str="overview.noTeams" />
						)}
					</span>
				)
			}}
			event={asPlan(draft)}
		/>
	)
}
