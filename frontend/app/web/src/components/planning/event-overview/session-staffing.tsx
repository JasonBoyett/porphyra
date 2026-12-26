import { Localized } from "@/localization"
import { teamStatus } from "../team-card/team-status"
import type { SessionStaffingProps } from "./types"

/** The one thing to know about a session's people. */
export function SessionStaffing({ event, session }: SessionStaffingProps) {
	const statuses = event.ministries
		.flatMap((ministry) => ministry.teams)
		.filter((team) => team.sessionId === session.id)
		.map((team) => teamStatus(team))
	const total = (count: "open" | "pending") =>
		statuses.reduce((sum, status) => sum + status[count], 0)
	const open = total("open")
	const pending = total("pending")

	if (statuses.length === 0) {
		return (
			<span className="text-sm text-muted-foreground">
				<Localized str="overview.noTeams" />
			</span>
		)
	}
	if (open > 0) {
		return (
			<span className="text-sm font-semibold text-primary">
				<Localized pluralize str="overview.open" values={{ count: open }} />
			</span>
		)
	}
	return (
		<span className="text-sm text-muted-foreground">
			{pending > 0 ? (
				<Localized pluralize str="overview.waiting" values={{ count: pending }} />
			) : (
				<Localized str="overview.full" />
			)}
		</span>
	)
}
