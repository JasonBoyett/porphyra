import type { CampusEventPlanning } from "@/api/client"

type PlannedTeam = CampusEventPlanning["ministries"][number]["teams"][number]

/** How full a team is, and the one thing about it most worth saying. */
export function teamStatus(team: PlannedTeam) {
	const roles = Object.values(team.roles)
	const required = roles.reduce((total, role) => total + role.count, 0)
	const accepted = roles.reduce(
		(total, role) => total + (role.acceptedCount ?? role.scheduledUsers.length),
		0,
	)
	const pending = roles.reduce((total, role) => total + (role.pendingCount ?? 0), 0)
	const open = roles.reduce(
		(total, role) =>
			total +
			Math.max(
				0,
				role.count - (role.acceptedCount ?? role.scheduledUsers.length) - (role.pendingCount ?? 0),
			),
		0,
	)
	const requests = team.volunteerRequests ?? []
	const isCancelled = requests.some((request) => request.status === "cancelled")
	const isDeclined = requests.some((request) => request.status === "rejected")
	const counts = { accepted, pending, open, required }

	if (isCancelled || isDeclined) {
		return {
			...counts,
			className: "bg-rejected/10 text-rejected hover:bg-rejected/10",
			statusKey: isCancelled ? "planning.cancelledAssignments" : "planning.pendingRejections",
		} as const
	}
	if (accepted + pending < required) {
		return {
			...counts,
			className: "bg-secondary/60 text-secondary-foreground hover:bg-secondary/60",
			statusKey: "planning.needsVolunteers",
		} as const
	}
	if (pending > 0) {
		return {
			...counts,
			className: "bg-accent/20 text-accent-foreground hover:bg-accent/20",
			statusKey: "planning.awaitingConfirmation",
		} as const
	}
	return {
		...counts,
		className: "bg-primary/10 text-primary hover:bg-primary/10",
		statusKey: "planning.ready",
	} as const
}
