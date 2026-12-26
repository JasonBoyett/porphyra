import { Badge } from "@/components/ui/badge"
import { ComputedText, Localized, useTranslation } from "@/localization"
import { PlannedEventLink } from "./planned-event-link"
import type { CalendarSessionRowProps } from "./types"

const rowClassName = "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-3 py-2 text-sm"

/** One session, listed under the larger event it belongs to. */
export function CalendarSessionRow({ churchId, entry, onHoverDay }: CalendarSessionRowProps) {
	const { activeLocale } = useTranslation()
	const when = new Intl.DateTimeFormat(activeLocale, {
		weekday: "short",
		hour: "numeric",
		minute: "2-digit",
		timeZone: entry.timeZone,
	}).format(new Date(entry.startsAt))
	const hoverHandlers = {
		onMouseEnter: () => onHoverDay(entry.dayKey),
		onMouseLeave: () => onHoverDay(null),
		onFocus: () => onHoverDay(entry.dayKey),
		onBlur: () => onHoverDay(null),
	}

	const details = (
		<>
			<time className="w-28 shrink-0 text-muted-foreground" dateTime={entry.startsAt}>
				<ComputedText value={when} />
			</time>
			<span className="min-w-0 flex-1 basis-32 font-medium wrap-anywhere">
				<ComputedText value={entry.sessionName ?? entry.title} />
			</span>
		</>
	)

	if (entry.kind === "open") {
		return (
			<li {...hoverHandlers} className={rowClassName}>
				{details}
			</li>
		)
	}

	return (
		<li {...hoverHandlers}>
			<PlannedEventLink
				churchId={churchId}
				className={`${rowClassName} transition-colors hover:bg-accent/40`}
				entry={entry}
				sessionId={entry.sessionId}
			>
				{details}
				{entry.isPending && (
					<Badge variant="secondary">
						<Localized str="sessions.pending" />
					</Badge>
				)}
			</PlannedEventLink>
		</li>
	)
}
