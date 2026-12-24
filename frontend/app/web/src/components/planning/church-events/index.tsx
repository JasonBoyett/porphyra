import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SeriesEditor } from "../series-editor"
import { SeriesReminders } from "../series-reminders"
import { ProjectedCard } from "./projected-card"
import { SeriesList } from "./series-list"
import { CalendarDaysIcon, ClockIcon, MapPinIcon, PlusIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DatedCard } from "@/components/dated-card"
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty"
import { ComputedText, Localized, useTranslation } from "@/localization"
import type { CampusEventListItem, ChurchEventsProps, SeriesSelection } from "./types"

const EventCard = ({ event }: { event: CampusEventListItem }) => {
	const { activeLocale } = useTranslation()
	const startsAt = new Date(event.startsAt)
	const timeZone = event.timeZone
	const dateAndTime = new Intl.DateTimeFormat(activeLocale, {
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
		month: "long",
		timeZone,
		timeZoneName: "short",
		weekday: "long",
	}).format(startsAt)

	return (
		<Link
			className="block"
			params={{ churchId: event.churchId, eventId: event.id }}
			search={event.status === "draft" ? { step: "details" } : undefined}
			to={
				event.status === "draft"
					? "/app/planning/$churchId/events/$eventId/setup"
					: "/app/planning/$churchId/events/$eventId"
			}
		>
			<DatedCard
				className="group transition-colors hover:border-primary/40 hover:bg-accent/30"
				dateTime={event.startsAt}
				timeZone={event.timeZone}
			>
				<div className="flex min-h-36 flex-col justify-center">
					<CardHeader className="gap-3 py-5">
						<div className="flex flex-wrap items-start justify-between gap-3">
							<div className="flex min-w-0 flex-col gap-1.5">
								<CardTitle className="font-serif text-xl">
									<ComputedText value={event.title} />
									{event.recurringEventId && (
										<Badge variant="outline" className="ms-2">
											<Localized str="series.badge" />
										</Badge>
									)}
								</CardTitle>
								<CardDescription className="flex flex-col gap-1.5">
									<span className="flex items-center gap-2">
										<ClockIcon aria-hidden="true" />
										<ComputedText value={dateAndTime} />
									</span>
									<span className="flex items-center gap-2">
										<MapPinIcon aria-hidden="true" />
										{event.isChurchWide ? (
											<Localized str="series.wholeChurchAt" values={{ place: event.campusName }} />
										) : (
											<ComputedText value={event.campusName} />
										)}
									</span>
								</CardDescription>
							</div>
							<Badge
								variant={event.status === "draft" || event.isFullyStaffed ? "secondary" : "outline"}
							>
								<Localized
									str={
										event.status === "draft"
											? "planning.draft"
											: event.isFullyStaffed
												? "planning.ready"
												: "planning.needsVolunteers"
									}
								/>
							</Badge>
						</div>
					</CardHeader>
					<CardContent className="sr-only">
						<Localized str="planning.openEvent" />
					</CardContent>
				</div>
			</DatedCard>
		</Link>
	)
}

export const ChurchEvents = ({
	church,
	events,
	isLoading,
	manageableCampusIds,
	recurring,
	recurringError,
	teamTemplates,
	onSaveSeries,
	onEditSeries,
	onSaveChurchSeries,
	onSyncEvent,
	onSaveOccurrence,
}: ChurchEventsProps) => {
	const [selection, setSelection] = useState<SeriesSelection | null>(null)
	const [tab, setTab] = useState("upcoming")
	const [limit, setLimit] = useState(12)
	const manageableCampuses = church.campuses.filter((campus) => manageableCampusIds.has(campus.id))
	const canCreateEvent = manageableCampuses.length > 0
	const series = (recurring?.series ?? []).filter((item) => manageableCampusIds.has(item.campusId))
	const projected = series
		.flatMap((item) => item.upcoming.map((startsAt) => ({ startsAt, series: item })))
		.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
	const byDate = [
		...events.map((event) => ({ startsAt: event.startsAt, event })),
		...projected.slice(0, limit),
	].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
	const createButton = (
		<Button asChild>
			<Link params={{ churchId: church.id }} to="/app/planning/$churchId/events/new">
				<PlusIcon data-icon="inline-start" />
				<Localized str="planning.createEvent" />
			</Link>
		</Button>
	)

	return (
		<main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-12">
			<header className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex flex-col gap-1">
					<h1 className="font-serif text-3xl font-bold">
						<ComputedText value={church.name} />
					</h1>
					{!canCreateEvent && (
						<p className="text-muted-foreground">
							<Localized str="planning.upcomingEvents" />
						</p>
					)}
				</div>
				{canCreateEvent && (
					<div className="flex flex-wrap gap-2">
						<Button variant="outline" onClick={() => setSelection({})}>
							<Localized str="series.create" />
						</Button>
						{createButton}
					</div>
				)}
			</header>
			<SeriesReminders
				church={church}
				series={series}
				onPlan={(series, origin) => setSelection({ series, origin })}
			/>
			{canCreateEvent && (
				<Tabs value={tab} onValueChange={setTab}>
					<TabsList>
						<TabsTrigger value="upcoming">
							<Localized str="planning.upcomingEvents" />
						</TabsTrigger>
						<TabsTrigger value="series">
							<Localized str="series.recurring" />
						</TabsTrigger>
					</TabsList>
				</Tabs>
			)}
			{recurringError && (
				<p role="alert">
					<Localized str="series.loadError" />
				</p>
			)}
			{selection && canCreateEvent && (
				<SeriesEditor
					church={church}
					campuses={manageableCampuses}
					churchWide={
						recurring?.canManageTemplates && onSaveChurchSeries
							? { series: recurring.churchSeries ?? [], onSave: onSaveChurchSeries }
							: undefined
					}
					onClose={() => setSelection(null)}
					teamTemplates={teamTemplates}
					onSave={onSaveSeries}
					edit={{ onEdit: onEditSeries, onSync: onSyncEvent }}
					series={selection.series}
					occurrence={
						selection.origin
							? {
									origin: selection.origin,
									volunteers: recurring?.volunteers ?? [],
									onSave: onSaveOccurrence,
								}
							: undefined
					}
				/>
			)}

			{isLoading ? (
				<p className="text-muted-foreground">
					<Localized str="planning.loadingEvents" />
				</p>
			) : canCreateEvent && tab === "series" ? (
				<SeriesList church={church} series={series} onEdit={setSelection} />
			) : byDate.length > 0 ? (
				<div className="flex flex-col gap-4">
					{byDate.map((row) =>
						"event" in row ? (
							<EventCard event={row.event} key={row.event.id} />
						) : (
							<ProjectedCard
								churchId={church.id}
								key={`${row.series.id}-${row.startsAt}`}
								series={row.series}
								date={row.startsAt}
								campusName={church.campuses.find((c) => c.id === row.series.campusId)?.name ?? ""}
								onSelect={() => setSelection({ series: row.series, origin: row.startsAt })}
							/>
						),
					)}
					{projected.length > limit && (
						<Button variant="outline" onClick={() => setLimit(limit + 12)}>
							<Localized str="series.more" />
						</Button>
					)}
				</div>
			) : (
				<Empty className="border">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<CalendarDaysIcon aria-hidden="true" />
						</EmptyMedia>
						<EmptyTitle>
							<Localized str="planning.noUpcomingEvents" />
						</EmptyTitle>
						<EmptyDescription>
							<Localized
								str={
									canCreateEvent
										? "planning.noEventsCreateDescription"
										: "planning.noEventsDescription"
								}
							/>
						</EmptyDescription>
					</EmptyHeader>
					{canCreateEvent ? <EmptyContent>{createButton}</EmptyContent> : null}
				</Empty>
			)}
		</main>
	)
}
