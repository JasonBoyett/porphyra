import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import type { PlannedEventLinkProps } from "./types"

/** Opens an event, or one session of it. A draft opens in setup. */
export function PlannedEventLink({
	churchId,
	entry,
	sessionId,
	className,
	children,
}: PlannedEventLinkProps) {
	const isDraft = entry.status === "draft"
	return (
		<Link
			className={cn(className, "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50")}
			params={{ churchId, eventId: entry.eventId }}
			search={
				isDraft
					? { step: sessionId ? "teams" : "details", session: sessionId }
					: { session: sessionId }
			}
			to={
				isDraft
					? "/app/planning/$churchId/events/$eventId/setup"
					: "/app/planning/$churchId/events/$eventId"
			}
		>
			{children}
		</Link>
	)
}
