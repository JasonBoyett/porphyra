import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
	Localized,
	LocalizationScope,
	useSimpleLocalizedString,
	useTranslation,
} from "@/localization"
import { buildEntries, markersByDay } from "./build-entries"
import { dayKeyOf, monthKeyOf, parseDayKey, parseMonthKey, weekStartsOn } from "./days"
import { CalendarCaption } from "./calendar-caption"
import { CalendarDay } from "./calendar-day"
import { CalendarWeekday } from "./calendar-weekday"
import { CalendarEventList } from "./event-list"
import type { CalendarDayMarker, ChurchCalendarProps } from "./types"

// One dot per day, colored by the most pressing thing happening on it.
const markerClassNames: Record<CalendarDayMarker, string> = {
	severe: "after:bg-destructive",
	warning: "after:bg-amber-500",
	planned: "after:bg-primary",
	open: "after:bg-muted-foreground/60",
}

const dotClassName =
	"after:pointer-events-none after:absolute after:inset-x-0 after:bottom-1 after:mx-auto after:size-1.5 after:rounded-full"

// Today carries a ring and weight as well as green, so it does not rely on color alone.
const todayClassName =
	"rounded-md bg-emerald-500/15 font-bold text-emerald-700 ring-1 ring-emerald-600 dark:text-emerald-300 dark:ring-emerald-400"

export function ChurchCalendar({
	churchId,
	calendar,
	isLoading,
	isError,
	month,
	selectedDay,
	onMonthChange,
	onSelectDay,
}: ChurchCalendarProps) {
	const { activeLocale } = useTranslation()
	const [hoveredDay, setHoveredDay] = useState<string | null>(null)
	const previousMonthLabel = useSimpleLocalizedString("churchCalendar.previousMonth")
	const nextMonthLabel = useSimpleLocalizedString("churchCalendar.nextMonth")

	const [now] = useState(() => Date.now())
	const entries = calendar ? buildEntries(calendar, now) : []
	const markers = markersByDay(entries)
	const visibleEntries = entries.filter((entry) =>
		selectedDay === null ? entry.dayKey.startsWith(month) : entry.dayKey === selectedDay,
	)
	const daysWith = (marker: CalendarDayMarker) => (date: Date) =>
		markers.get(dayKeyOf(date)) === marker
	const selectedLabel =
		selectedDay === null
			? null
			: new Intl.DateTimeFormat(activeLocale, { dateStyle: "medium" }).format(
					parseDayKey(selectedDay),
				)

	return (
		<LocalizationScope name="church-calendar">
			<Card>
				<CardHeader>
					<CardTitle className="font-serif text-xl">
						<Localized str="churchCalendar.title" />
					</CardTitle>
				</CardHeader>
				<CardContent className="grid gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
					<Calendar
						className="mx-auto p-0 [--cell-size:--spacing(10)] md:mx-0"
						classNames={{
							today: todayClassName,
							// A gap keeps neighboring rings (today, hover) from touching.
							week: "mt-2 flex w-full gap-1",
							weekdays: "flex gap-1",
						}}
						components={{
							CaptionLabel: CalendarCaption,
							DayButton: CalendarDay,
							Weekday: CalendarWeekday,
						}}
						formatters={{
							formatCaption: (date) =>
								new Intl.DateTimeFormat(activeLocale, { month: "long", year: "numeric" }).format(
									date,
								),
							formatWeekdayName: (date) =>
								new Intl.DateTimeFormat(activeLocale, { weekday: "short" }).format(date),
						}}
						labels={{
							labelNext: () => nextMonthLabel,
							labelPrevious: () => previousMonthLabel,
						}}
						mode="single"
						modifiers={{
							hovered: (date) => hoveredDay !== null && dayKeyOf(date) === hoveredDay,
							severe: daysWith("severe"),
							warning: daysWith("warning"),
							planned: daysWith("planned"),
							open: daysWith("open"),
						}}
						modifiersClassNames={{
							hovered: "rounded-md ring-2 ring-primary",
							severe: `${dotClassName} ${markerClassNames.severe}`,
							warning: `${dotClassName} ${markerClassNames.warning}`,
							planned: `${dotClassName} ${markerClassNames.planned}`,
							open: `${dotClassName} ${markerClassNames.open}`,
						}}
						month={parseMonthKey(month)}
						onMonthChange={(next) => onMonthChange(monthKeyOf(next))}
						onSelect={(date) => onSelectDay(date ? dayKeyOf(date) : null)}
						selected={selectedDay === null ? undefined : parseDayKey(selectedDay)}
						weekStartsOn={weekStartsOn(activeLocale)}
					/>
					<div className="flex min-w-0 flex-col gap-3">
						{selectedLabel !== null && (
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="text-sm font-medium">
									<Localized str="churchCalendar.showingDate" values={{ date: selectedLabel }} />
								</p>
								<Button onClick={() => onSelectDay(null)} size="sm" variant="ghost">
									<Localized str="churchCalendar.showAll" />
								</Button>
							</div>
						)}
						<CalendarEventList
							churchId={churchId}
							entries={visibleEntries}
							hasSelectedDay={selectedDay !== null}
							isError={isError}
							isLoading={isLoading && calendar === undefined}
							onHoverDay={setHoveredDay}
						/>
					</div>
				</CardContent>
			</Card>
		</LocalizationScope>
	)
}
