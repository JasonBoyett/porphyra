import { CalendarDays, Clock3, EllipsisIcon, PencilIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { EventDoors } from "@/components/planning/event-doors"
import { EventSessions } from "../event-sessions"
import { TeamCard } from "@/components/planning/team-card"
import { ComputedText, Localized, LocalizationScope } from "@/localization"
import type { PorphyraTranslationKey } from "@porphyra/frontend/localization"
import type { PlanningScheduleBoardProps, ScheduleFilter } from "./types"

const filters = [
	{ id: "all", label: "common.all" },
	{ id: "attention", label: "planning.needsAttention" },
	{ id: "confirmed", label: "planning.confirmed" },
	{ id: "my-teams", label: "planning.myTeams" },
] as const satisfies readonly { id: ScheduleFilter; label: PorphyraTranslationKey }[]

const formatDate = (value: string, timeZone: string) =>
	new Intl.DateTimeFormat(undefined, {
		dateStyle: "full",
		timeZone,
	}).format(new Date(value))

const formatTime = (value: string, timeZone: string) =>
	new Intl.DateTimeFormat(undefined, {
		hour: "numeric",
		minute: "2-digit",
		timeZone,
		timeZoneName: "short",
	}).format(new Date(value))

export const PlanningScheduleBoard = (props: PlanningScheduleBoardProps) => {
	return (
		<main className="mx-auto max-w-310 px-6 pt-14 pb-16 max-md:px-4 max-md:pt-10 max-md:pb-8">
			<header className="mb-8 flex items-end justify-between gap-8 max-md:flex-col max-md:items-stretch max-md:gap-4">
				<div>
					<LocalizationScope name="planning.schedule-eyebrow">
						<Localized asChild str="planning.servicePlanning">
							<p className="porphyra-eyebrow" />
						</Localized>
					</LocalizationScope>
					<div className="flex flex-row items-center gap-4">
						<h1 className="m-0 font-serif text-[clamp(2.35rem,5vw,4.4rem)] leading-[.98] tracking-[-.05em]">
							<ComputedText value={props.event.title} />
						</h1>
						{props.canEdit ? (
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button className="size-11" size="icon" variant="ghost">
										<EllipsisIcon aria-hidden="true" />
										<span className="sr-only">
											<Localized str="planning.eventActions" />
										</span>
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuGroup>
										<DropdownMenuItem onSelect={props.onEdit}>
											<PencilIcon aria-hidden="true" />
											<Localized str="planning.editEvent" />
										</DropdownMenuItem>
									</DropdownMenuGroup>
								</DropdownMenuContent>
							</DropdownMenu>
						) : null}
					</div>
					<p className="mt-3 flex flex-wrap items-center gap-2 font-semibold text-muted-foreground">
						<CalendarDays aria-hidden="true" size={17} />
						<ComputedText value={formatDate(props.event.startsAt, props.event.timeZone)} />
						<span aria-hidden="true">·</span>
						<Clock3 aria-hidden="true" size={17} />
						<LocalizationScope name="planning.event-start-time">
							<Localized
								str="planning.eventStartsAt"
								values={{ time: formatTime(props.event.startsAt, props.event.timeZone) }}
							/>
						</LocalizationScope>
					</p>
					<EventDoors event={props.event} onAcknowledge={props.sessions.onAcknowledgeDoors} />
				</div>
				<div className="flex items-end gap-2">
					<label className="grid min-w-[min(100%,20rem)] gap-2 text-sm font-bold">
						<LocalizationScope name="planning.event-selector-label">
							<Localized asChild str="planning.event">
								<span />
							</Localized>
						</LocalizationScope>
						<select
							aria-label="Event"
							className="h-11 w-full rounded-md border border-input bg-card px-3 text-[.95rem] font-semibold outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
							onChange={(choice) => props.onSelectedEventChange(choice.target.value)}
							value={props.selectedEventId}
						>
							{props.events.map((item) => (
								<option key={item.id} value={item.id}>
									<ComputedText value={item.title} />
								</option>
							))}
						</select>
					</label>
				</div>
			</header>
			<EventSessions event={props.event} {...props.sessions} />

			<section
				aria-label="Schedule filters"
				className="porphyra-panel flex items-end justify-between gap-6 max-md:flex-col max-md:items-stretch max-md:gap-4"
			>
				<label className="grid min-w-[min(100%,20rem)] gap-2 text-sm font-bold">
					<LocalizationScope name="planning.ministry-selector-label">
						<Localized asChild str="planning.ministry">
							<span />
						</Localized>
					</LocalizationScope>
					<select
						className="h-11 w-full rounded-md border border-input bg-card px-3 text-[.95rem] font-semibold outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
						onChange={(choice) => props.onMinistryChange(choice.target.value)}
						value={props.ministry}
					>
						<LocalizationScope name="planning.all-ministries-option">
							<Localized asChild str="planning.allMinistries">
								<option />
							</Localized>
						</LocalizationScope>
						{props.event.ministries.map((eventMinistry) => (
							<option key={eventMinistry.id}>
								<ComputedText value={eventMinistry.name} />
							</option>
						))}
					</select>
				</label>
				<div className="grid gap-2">
					<LocalizationScope name="planning.filter-label">
						<Localized asChild str="planning.show">
							<span className="text-sm font-bold" />
						</Localized>
					</LocalizationScope>
					<ToggleGroup
						aria-label="Team status"
						className="flex w-fit flex-wrap gap-2"
						onValueChange={(value: string) =>
							value && props.onFilterChange(value as ScheduleFilter)
						}
						spacing={2}
						type="single"
						value={props.filter}
						variant="outline"
					>
						{filters.map((item) => (
							<ToggleGroupItem
								className="porphyra-filter-item font-bold data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
								key={item.id}
								value={item.id}
							>
								<LocalizationScope name={`planning.filter-${item.id}`}>
									<Localized str={item.label} />
								</LocalizationScope>
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				</div>
			</section>

			<LocalizationScope name="planning.planned-team-count">
				<p aria-live="polite" className="my-6 text-sm text-muted-foreground">
					<Localized
						pluralize
						str="planning.plannedTeamCount"
						values={{ count: props.visibleTeamCount }}
					/>
				</p>
			</LocalizationScope>
			<LocalizationScope name="planning.team-rosters">
				<section aria-label="Planned teams" className="grid gap-9">
					{props.teamsByMinistry.map((group) => (
						<section
							aria-labelledby={`${group.name.toLowerCase()}-heading`}
							className="grid gap-3"
							key={group.name}
						>
							<h2 className="m-0 font-serif text-3xl" id={`${group.name.toLowerCase()}-heading`}>
								<ComputedText value={group.name} />
							</h2>
							<div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
								{group.teams.map(({ team }) => (
									<TeamCard
										event={props.event}
										key={team.id}
										onSchedule={(roleName, replacementRequestId) =>
											props.onSchedule(team.id, roleName, replacementRequestId)
										}
										team={team}
									/>
								))}
							</div>
						</section>
					))}
					{props.teamsByMinistry.length === 0 && (
						<div className="rounded-xl border border-dashed p-8 text-center">
							<h2>
								<Localized str="planning.noTeams" />
							</h2>
							<p>
								<Localized str="planning.noTeamsDescription" />
							</p>
						</div>
					)}
				</section>
			</LocalizationScope>
		</main>
	)
}
