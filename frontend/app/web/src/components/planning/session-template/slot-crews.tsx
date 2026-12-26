import { Localized } from "@/localization"
import { CrewSessions } from "../team-shift/crew-sessions"
import { crewsOf } from "../team-shift/crews"
import { asPlan, toggleCrewSession } from "./template-drafts"
import type { SlotCrewsProps } from "./types"
import { useDayLabel } from "./use-day-label"
import { usePartNames } from "./use-part-names"

/** Which sessions a team's people serve together. */
export function SlotCrews({ draft, slotKey, team, teamName, onChange }: SlotCrewsProps) {
	const dayLabel = useDayLabel()
	const partNames = usePartNames()
	if (draft.slots.length < 2) return null

	const plan = asPlan(draft)
	const crew = draft.crews.find((item) => item.id === team.shiftId)

	return (
		<details className="rounded-md border p-3">
			<summary className="cursor-pointer text-sm font-medium">
				<Localized str={crew ? "crews.serves" : "crews.alsoServe"} />
			</summary>
			<div className="flex flex-col gap-3 pt-3">
				{crew && (
					<p className="text-sm text-muted-foreground">
						<Localized str="crews.rolesShared" />
					</p>
				)}
				<CrewSessions
					crew={crew}
					dayLabel={dayLabel}
					onToggle={(toggled) =>
						onChange(toggleCrewSession(draft, { openKey: slotKey, team, toggled }, partNames))
					}
					openSessionId={slotKey}
					otherCrews={crewsOf(plan, team.teamId).filter((other) => other.id !== crew?.id)}
					plan={plan}
					teamName={teamName}
				/>
			</div>
		</details>
	)
}
