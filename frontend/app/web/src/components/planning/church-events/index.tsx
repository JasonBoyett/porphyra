import { Link } from "@tanstack/react-router"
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
import type { CampusEventListItem, ChurchEventsProps } from "./types"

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
					? "/app/planning/churches/$churchId/events/$eventId/setup"
					: "/app/planning/churches/$churchId/events/$eventId"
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
								</CardTitle>
								<CardDescription className="flex flex-col gap-1.5">
									<span className="flex items-center gap-2">
										<ClockIcon aria-hidden="true" />
										<ComputedText value={dateAndTime} />
									</span>
									<span className="flex items-center gap-2">
										<MapPinIcon aria-hidden="true" />
										<ComputedText value={event.campusName} />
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
}: ChurchEventsProps) => {
	const manageableCampuses = church.campuses.filter((campus) => manageableCampusIds.has(campus.id))
	const canCreateEvent = manageableCampuses.length > 0
	const createButton = (
		<Button asChild>
			<Link params={{ churchId: church.id }} to="/app/planning/churches/$churchId/events/new">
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
					<p className="text-muted-foreground">
						<Localized str="planning.upcomingEvents" />
					</p>
				</div>
				{canCreateEvent ? createButton : null}
			</header>

			{isLoading ? (
				<p className="text-muted-foreground">
					<Localized str="planning.loadingEvents" />
				</p>
			) : events.length > 0 ? (
				<div className="flex flex-col gap-4">
					{events.map((event) => (
						<EventCard event={event} key={event.id} />
					))}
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
