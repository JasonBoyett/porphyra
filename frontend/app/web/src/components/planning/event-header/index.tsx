import { CalendarDays, Clock3, EllipsisIcon, PencilIcon } from "lucide-react"

import { EventDoors } from "@/components/planning/event-doors"
import { Button } from "@/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ComputedText, Localized, LocalizationScope } from "@/localization"
import type { EventHeaderProps } from "./types"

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

/** An event's title, date and doors, with a way to switch events. */
export const EventHeader = (props: EventHeaderProps) => (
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
								{props.actions}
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
			<EventDoors event={props.event} onAcknowledge={props.onAcknowledgeDoors} />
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
)
