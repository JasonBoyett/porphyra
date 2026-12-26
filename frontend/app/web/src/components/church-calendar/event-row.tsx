import { Link } from "@tanstack/react-router"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ComputedText, Localized, useTranslation } from "@/localization"
import { cn } from "cn"
import { PlannedEventLink } from "./planned-event-link"
import { PlannedStatusBadge } from "./planned-status-badge"
import type { CalendarEventRowProps } from "./types"
import { CalendarUrgencyBadge } from "./urgency-badge"

export function CalendarEventRow({ churchId, entry, onHoverDay }: CalendarEventRowProps) {
	const { activeLocale } = useTranslation()
	const when = new Intl.DateTimeFormat(activeLocale, {
		weekday: "short",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
		timeZone: entry.timeZone,
		timeZoneName: "short",
	}).format(new Date(entry.startsAt))

	const isPlanned = entry.kind === "planned"
	const anchorDay = entry.anchorStartsAt
		? new Intl.DateTimeFormat(activeLocale, {
				weekday: "long",
				month: "short",
				day: "numeric",
				timeZone: entry.timeZone,
			}).format(new Date(entry.anchorStartsAt))
		: null
	const hasAction = isPlanned || entry.canManage
	const hoverHandlers = {
		onMouseEnter: () => onHoverDay(entry.dayKey),
		onMouseLeave: () => onHoverDay(null),
		onFocus: () => onHoverDay(entry.dayKey),
		onBlur: () => onHoverDay(null),
	}

	const details = (
		<div className="flex min-w-0 flex-col gap-0.5">
			<span className="flex flex-wrap items-center gap-2 font-medium text-foreground">
				{entry.kind === "open" && entry.urgency && <CalendarUrgencyBadge urgency={entry.urgency} />}
				{entry.sessionName ? (
					anchorDay ? (
						<Localized
							str="sessions.forEvent"
							values={{ session: entry.sessionName, event: entry.title, day: anchorDay }}
						/>
					) : (
						<Localized
							str="sessions.atEvent"
							values={{ session: entry.sessionName, event: entry.title }}
						/>
					)
				) : (
					<ComputedText value={entry.title} />
				)}
			</span>
			<time className="text-sm text-muted-foreground" dateTime={entry.startsAt}>
				{entry.isChurchWide ? (
					<Localized
						str="series.wholeChurchAt"
						values={{ place: `${entry.campusName} · ${when}` }}
					/>
				) : (
					<ComputedText value={`${entry.campusName} · ${when}`} />
				)}
			</time>
		</div>
	)

	const rowClassName = cn(
		"flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors",
		anchorDay && "border-primary/40 bg-primary/5",
		(!isPlanned || entry.isPending) && "border-dashed bg-muted/30",
		hasAction && "hover:border-primary/40 hover:bg-accent/30",
	)

	if (isPlanned) {
		return (
			<li {...hoverHandlers}>
				<PlannedEventLink
					churchId={churchId}
					className={rowClassName}
					entry={entry}
					sessionId={entry.sessionId}
				>
					{details}
					{entry.isPending && (
						<Badge variant="secondary">
							<Localized str="sessions.pending" />
						</Badge>
					)}
					<PlannedStatusBadge entry={entry} />
				</PlannedEventLink>
			</li>
		)
	}

	return (
		// Read-only rows have no control to focus, so the row itself takes focus. That lets
		// keyboard and touch users reveal the row's date on the calendar like hover does.
		<li {...hoverHandlers} className={rowClassName} tabIndex={entry.canManage ? undefined : 0}>
			{details}
			{entry.canManage && (
				<Button asChild size="sm" variant="outline">
					<Link
						params={{ churchId, seriesId: entry.seriesId }}
						search={{ occurrence: entry.originalOccurrenceAt ?? entry.startsAt }}
						to="/app/planning/$churchId/events/series/$seriesId"
					>
						<Localized str="churchCalendar.viewSeries" />
					</Link>
				</Button>
			)}
		</li>
	)
}
