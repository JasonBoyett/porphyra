import { Link } from "@tanstack/react-router"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"
import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { ComputedText, Localized, useSimpleLocalizedString, useTranslation } from "@/localization"
import { datePartInTimeZone } from "@/lib/date-time"
import { PlannedEventLink } from "./planned-event-link"
import { PlannedStatusBadge } from "./planned-status-badge"
import { CalendarSessionRow } from "./session-row"
import type { CalendarEventGroupProps } from "./types"
import { CalendarUrgencyBadge } from "./urgency-badge"

/** A larger event as one card, with its sessions folded away or listed inside. */
export function CalendarEventGroup({
	churchId,
	sessions,
	defaultOpen,
	onHoverDay,
}: CalendarEventGroupProps) {
	const { activeLocale } = useTranslation()
	const [isOpen, setIsOpen] = useState(defaultOpen)
	const listId = useId()
	const [event] = sessions
	const toggleLabel = useSimpleLocalizedString(
		isOpen ? "churchCalendar.hideSessions" : "churchCalendar.showSessions",
		{ event: event.title },
	)

	// The event's own day, even where only an earlier sound check is listed.
	const onTheDay = sessions.find((session) => !session.anchorStartsAt)
	const startsAt = onTheDay?.startsAt ?? event.anchorStartsAt ?? event.startsAt
	const day = new Intl.DateTimeFormat(activeLocale, {
		weekday: "short",
		month: "short",
		day: "numeric",
		timeZone: event.timeZone,
	}).format(new Date(startsAt))
	const dayKey = datePartInTimeZone(new Date(startsAt), event.timeZone)
	const hoverHandlers = {
		onMouseEnter: () => onHoverDay(dayKey),
		onMouseLeave: () => onHoverDay(null),
		onFocus: () => onHoverDay(dayKey),
		onBlur: () => onHoverDay(null),
	}

	const details = (
		<span className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
			<span className="flex flex-wrap items-center gap-2 font-medium text-foreground">
				{event.kind === "open" && event.urgency && <CalendarUrgencyBadge urgency={event.urgency} />}
				<ComputedText value={event.title} />
			</span>
			<span className="text-sm text-muted-foreground">
				{event.isChurchWide ? (
					<Localized
						str="series.wholeChurchAt"
						values={{ place: `${event.campusName} · ${day}` }}
					/>
				) : (
					<ComputedText value={`${event.campusName} · ${day}`} />
				)}
			</span>
		</span>
	)
	const headerClassName =
		"flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3"

	return (
		<li className={cn("rounded-lg border", event.kind === "open" && "border-dashed bg-muted/30")}>
			<div {...hoverHandlers} className="flex items-center">
				{event.kind === "planned" ? (
					<PlannedEventLink
						churchId={churchId}
						className={cn(headerClassName, "transition-colors hover:bg-accent/30")}
						entry={event}
					>
						{details}
						<PlannedStatusBadge entry={event} />
					</PlannedEventLink>
				) : (
					<div className={headerClassName}>
						{details}
						{event.canManage && (
							<Button asChild size="sm" variant="outline">
								<Link
									params={{ churchId, seriesId: event.seriesId }}
									search={{ occurrence: event.originalOccurrenceAt ?? event.startsAt }}
									to="/app/planning/$churchId/events/series/$seriesId"
								>
									<Localized str="churchCalendar.viewSeries" />
								</Link>
							</Button>
						)}
					</div>
				)}
				<Button
					aria-controls={isOpen ? listId : undefined}
					aria-expanded={isOpen}
					aria-label={toggleLabel}
					className="me-2 shrink-0 text-muted-foreground"
					onClick={() => setIsOpen(!isOpen)}
					size="sm"
					variant="ghost"
				>
					<Localized
						pluralize
						str="churchCalendar.sessionCount"
						values={{ count: sessions.length }}
					/>
					<ChevronDownIcon className={cn("transition-transform", isOpen && "rotate-180")} />
				</Button>
			</div>
			{isOpen && (
				<ul className="flex flex-col border-t p-1" id={listId}>
					{sessions.map((session) => (
						<CalendarSessionRow
							churchId={churchId}
							entry={session}
							key={session.key}
							onHoverDay={onHoverDay}
						/>
					))}
				</ul>
			)}
		</li>
	)
}
