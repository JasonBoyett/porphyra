import { Localized } from "@/localization"
import { groupEntries } from "./build-entries"
import { CalendarEventGroup } from "./event-group"
import { CalendarEventRow } from "./event-row"
import type { CalendarEventListProps } from "./types"

export function CalendarEventList({
	churchId,
	entries,
	hasSelectedDay,
	isError,
	isLoading,
	onHoverDay,
}: CalendarEventListProps) {
	if (isError) {
		return (
			<p className="text-sm text-destructive" role="alert">
				<Localized str="churchCalendar.loadError" />
			</p>
		)
	}

	if (isLoading) {
		return (
			<p className="text-sm text-muted-foreground">
				<Localized str="churchCalendar.loading" />
			</p>
		)
	}

	if (entries.length === 0) {
		return (
			<p className="text-sm text-muted-foreground">
				<Localized str={hasSelectedDay ? "churchCalendar.emptyDay" : "churchCalendar.emptyMonth"} />
			</p>
		)
	}

	return (
		<ul className="flex max-h-96 flex-col gap-2 overflow-y-auto p-1">
			{groupEntries(entries).map((item) =>
				"sessions" in item ? (
					<CalendarEventGroup
						churchId={churchId}
						// A month lists many events, so theirs start closed.
						defaultOpen={hasSelectedDay}
						key={`${item.key}-${hasSelectedDay ? "day" : "month"}`}
						onHoverDay={onHoverDay}
						sessions={item.sessions}
					/>
				) : (
					<CalendarEventRow
						churchId={churchId}
						entry={item}
						key={item.key}
						onHoverDay={onHoverDay}
					/>
				),
			)}
		</ul>
	)
}
