import { Localized } from "@/localization"
import { AddTeamToSession } from "../event-sessions/add-team-to-session"
import type { NoTeamsProps } from "./types"

/** Says whether the session has no teams at all, or the filters hide them. */
export function NoTeams({ event, sessions }: NoTeamsProps) {
	const { selected, teamOptions, onAddTeam, onCopyTeams } = sessions
	const hasTeams = event.ministries.some((ministry) =>
		ministry.teams.some((team) => !selected || !team.sessionId || team.sessionId === selected.id),
	)

	return (
		<div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-8 text-center">
			<h2>
				<Localized str={hasTeams ? "planning.noTeams" : "planning.noTeamsYet"} />
			</h2>
			<p className="max-w-prose">
				<Localized
					str={hasTeams ? "planning.noTeamsDescription" : "planning.noTeamsYetDescription"}
				/>
			</p>
			{!hasTeams && selected && (
				<AddTeamToSession
					event={event}
					onAddTeam={onAddTeam}
					onCopyTeams={onCopyTeams}
					session={selected}
					teamOptions={teamOptions}
				/>
			)}
		</div>
	)
}
