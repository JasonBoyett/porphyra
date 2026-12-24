import { ComputedText, LocalizationScope, useSimpleLocalizedString } from "@/localization"
import { CrewCard } from "../crew-card"
import { TeamCard } from "../team-card"
import { NoTeams } from "./no-teams"
import type { TeamRostersProps } from "./types"

/** Teams grouped by ministry. A team with a shift is a short card that opens it. */
export function TeamRosters(props: TeamRostersProps) {
	const label = useSimpleLocalizedString("planning.plannedTeams")
	const hasSeveralSessions = (props.event.sessions?.length ?? 0) > 1

	return (
		<LocalizationScope name="planning.team-rosters">
			<section aria-label={label} className="grid gap-9">
				{props.teamsByMinistry.map((group) => (
					<section
						aria-labelledby={`${group.name.toLowerCase()}-heading`}
						className="grid gap-3"
						key={group.name}
					>
						<h2 className="m-0 font-serif text-3xl" id={`${group.name.toLowerCase()}-heading`}>
							<ComputedText value={group.name} />
						</h2>
						<div className="grid grid-cols-2 items-start gap-4 max-md:grid-cols-1">
							{group.teams.map(({ team }) =>
								(team.shiftSessionIds?.length ?? 0) > 1 ? (
									<CrewCard
										event={props.event}
										key={team.id}
										onOpen={() => props.onOpenShift(team.id)}
										team={team}
									/>
								) : (
									<TeamCard
										event={props.event}
										key={team.id}
										onOpenShift={
											hasSeveralSessions && props.sessions.onSetShift
												? () => props.onOpenShift(team.id)
												: undefined
										}
										onSchedule={(roleName, replacementRequestId) =>
											props.onSchedule(team.id, roleName, replacementRequestId)
										}
										team={team}
										templateName={
											team.teamTemplateId ? props.templateNames.get(team.teamTemplateId) : undefined
										}
									/>
								),
							)}
						</div>
					</section>
				))}
				{props.teamsByMinistry.length === 0 && (
					<NoTeams event={props.event} sessions={props.sessions} />
				)}
			</section>
		</LocalizationScope>
	)
}
