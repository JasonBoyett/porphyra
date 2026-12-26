import { useState } from "react"

import { useTranslation } from "@/localization"
import { AddTeam } from "./add-team"
import { copySources } from "./copy-sources"
import { pendingState } from "./pending"
import { listOf, sessionLabel } from "./session-times"
import type { AddTeamToSessionProps } from "./types"

/** Adds a team to one session, or sets it up with another session's teams. */
export function AddTeamToSession({
	event,
	session,
	teamOptions,
	onAddTeam,
	onCopyTeams,
}: AddTeamToSessionProps) {
	const { activeLocale } = useTranslation()
	const [now] = useState(() => Date.now())
	const isLapsed = pendingState(session, now) === "lapsed"
	if (!onAddTeam || !teamOptions?.length || isLapsed) return null
	const sources = onCopyTeams ? copySources(event, session, teamOptions) : []

	return (
		<AddTeam
			copyOptions={sources.map(({ session: source, teamNames }) => ({
				sessionId: source.id,
				label: sessionLabel(source, event, activeLocale),
				teams: listOf(teamNames, activeLocale),
			}))}
			onAdd={(option) =>
				onAddTeam({
					teamId: option.teamId,
					templateId: option.templateId,
					sessionIds: [session.id],
				})
			}
			onCopy={async (fromSessionId) => onCopyTeams?.({ fromSessionId, sessionIds: [session.id] })}
			options={teamOptions}
			sessionNames={sessionLabel(session, event, activeLocale)}
		/>
	)
}
