import { useState } from "react"
import { CopyIcon, PencilLineIcon, PlusIcon } from "lucide-react"

import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ComputedText, Localized, LocalizationScope } from "@/localization"
import type { PorphyraTranslationKey } from "@porphyra/frontend/localization"
import { EventHeader } from "../event-header"
import { AddTeamToSession } from "../event-sessions/add-team-to-session"
import { PendingNotice } from "../event-sessions/pending-notice"
import { SessionDialogs } from "../event-sessions/session-dialogs"
import type { OpenSessionDialog } from "../event-sessions/types"
import { TeamRosters } from "../team-rosters"
import type { PlanningScheduleBoardProps, ScheduleFilter } from "./types"

const filters = [
	{ id: "all", label: "common.all" },
	{ id: "attention", label: "planning.needsAttention" },
	{ id: "confirmed", label: "planning.confirmed" },
	{ id: "my-teams", label: "planning.myTeams" },
] as const satisfies readonly { id: ScheduleFilter; label: PorphyraTranslationKey }[]

/** An event with a single session: its teams and people, all on one page. */
export const PlanningScheduleBoard = (props: PlanningScheduleBoardProps) => {
	const [dialog, setDialog] = useState<OpenSessionDialog | null>(null)
	const { selected, onSave, onClone } = props.sessions

	return (
		<main className="mx-auto max-w-310 px-6 pt-14 pb-16 max-md:px-4 max-md:pt-10 max-md:pb-8">
			<EventHeader
				actions={
					selected &&
					onSave &&
					onClone && (
						<>
							<DropdownMenuItem onSelect={() => setDialog({ kind: "edit", session: selected })}>
								<PencilLineIcon aria-hidden="true" />
								<Localized str="sessions.edit" />
							</DropdownMenuItem>
							<DropdownMenuItem onSelect={() => setDialog({ kind: "add" })}>
								<PlusIcon aria-hidden="true" />
								<Localized str="sessions.add" />
							</DropdownMenuItem>
							<DropdownMenuItem onSelect={() => setDialog({ kind: "clone", session: selected })}>
								<CopyIcon aria-hidden="true" />
								<Localized str="sessions.cloneThis" />
							</DropdownMenuItem>
						</>
					)
				}
				canEdit={props.canEdit}
				event={props.event}
				events={props.events}
				onAcknowledgeDoors={props.sessions.onAcknowledgeDoors}
				onEdit={props.onEdit}
				onSelectedEventChange={props.onSelectedEventChange}
				selectedEventId={props.selectedEventId}
			/>
			{selected && <PendingNotice onConfirm={props.sessions.onConfirm} session={selected} />}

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

			<div className="flex items-center justify-between gap-4">
				<LocalizationScope name="planning.planned-team-count">
					<p aria-live="polite" className="my-6 text-sm text-muted-foreground">
						<Localized
							pluralize
							str="planning.plannedTeamCount"
							values={{ count: props.visibleTeamCount }}
						/>
					</p>
				</LocalizationScope>
				{selected && (
					<AddTeamToSession
						event={props.event}
						onAddTeam={props.sessions.onAddTeam}
						onCopyTeams={props.sessions.onCopyTeams}
						session={selected}
						teamOptions={props.sessions.teamOptions}
					/>
				)}
			</div>
			<TeamRosters
				event={props.event}
				onOpenShift={props.onOpenShift}
				onSchedule={props.onSchedule}
				sessions={props.sessions}
				teamsByMinistry={props.teamsByMinistry}
				templateNames={props.templateNames}
			/>
			<SessionDialogs
				dialog={dialog}
				event={props.event}
				onClone={onClone}
				onClose={() => setDialog(null)}
				onDelete={props.sessions.onDelete}
				onSave={onSave}
			/>
		</main>
	)
}
