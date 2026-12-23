import { useEventSessions } from "./use-event-sessions"
import { useState } from "react"
import { toast } from "sonner"

import type { CampusEventPlanningWithActions } from "@/api/client"
import type { ApiClient } from "@/api/client-types"
import { EditEventDialog } from "@/components/planning/edit-event-dialog"
import { PlanningScheduleBoard as PlanningScheduleBoardView } from "@/components/planning/planning-schedule-board"
import type { ScheduleFilter } from "@/components/planning/planning-schedule-board/types"
import { SchedulingDialog } from "@/components/planning/scheduling-dialog"
import { Localized, LocalizationScope, useSimpleLocalizedString } from "@/localization"

export const PlanningScheduleBoard = (props: {
	apiClient: ApiClient
	churchId: string
	eventId: string
	sessionId?: string
	onSessionChange: (sessionId: string) => void
	onEventChange: (churchId: string, eventId: string) => void
}) => {
	const { apiClient } = props
	const [ministry, setMinistry] = useState("All ministries")
	const [filter, setFilter] = useState<ScheduleFilter>("all")
	const [isEditingEvent, setIsEditingEvent] = useState(false)
	const [roleToSchedule, setRoleToSchedule] = useState<{
		replacementRequestId?: string
		roleName: string
		teamId: string
	} | null>(null)
	const events = apiClient.getCampusEvents.useQuery()
	const dashboard = apiClient.getDashboard.useQuery()
	const permissions = apiClient.getChurchPermissions.useQuery({ church_id: props.churchId })
	const scheduleMinistry = apiClient.scheduleCampusEventMinistry.useMutation()
	const scheduleTeam = apiClient.scheduleCampusEventTeam.useMutation()
	const updateEvent = apiClient.updateCampusEvent.useMutation()
	const unableToSaveEvent = useSimpleLocalizedString("planning.unableToSaveEvent")

	const planning =
		apiClient.getCampusEventPlanning.useResourceQuery<CampusEventPlanningWithActions>({
			event_id: props.eventId,
		})
	const event = planning.data
	const church = dashboard.data?.churches.find((candidate) => candidate.id === props.churchId)
	const canManageChurchEvents = permissions.data?.permissions.includes("events.manage") ?? false
	const manageableCampuses = (church?.campuses ?? []).filter(
		(campus) =>
			canManageChurchEvents ||
			permissions.data?.campuses[campus.id]?.permissions.includes("events.manage"),
	)
	const canEditEvent =
		event !== undefined && manageableCampuses.some((campus) => campus.id === event.campusId)
	const sessions = useEventSessions(
		apiClient,
		event,
		props.sessionId,
		props.onSessionChange,
		canEditEvent,
	)
	const { selected } = sessions
	const campusAccess = event && permissions.data?.campuses[event.campusId]
	const canSchedule =
		permissions.data?.permissions.includes("schedule.manage") ||
		campusAccess?.permissions.includes("schedule.manage")
	const teams =
		event?.ministries.flatMap((eventMinistry) =>
			eventMinistry.teams
				.filter(
					(team) =>
						!selected || (team.sessionId ? team.sessionId === selected.id : selected.isPrimary),
				)
				.map((team) => ({
					ministry: eventMinistry.name,
					team,
				})),
		) ?? []
	const availableTeams = church?.ministries.flatMap((ministry) =>
		ministry.teams
			.filter((team) => {
				const canScheduleTeam =
					canSchedule ||
					(campusAccess?.teams[team.id]?.permissions.includes("schedule.manage") &&
						event?.ministries.some((item) => item.ministryId === ministry.id))
				return canScheduleTeam && !teams.some((planned) => planned.team.teamId === team.id)
			})
			.map((team) => ({
				id: team.id,
				name: team.name,
				ministryId: ministry.id,
				ministry: ministry.name,
			})),
	)
	const visibleTeams = teams.filter(
		({ ministry: teamMinistry, team }) =>
			(ministry === "All ministries" || teamMinistry === ministry) &&
			(filter === "all" ||
				(filter === "attention" && team.confirmedAt === null) ||
				(filter === "confirmed" && team.confirmedAt !== null) ||
				(filter === "my-teams" && team.volunteers.length > 0)),
	)
	const teamsByMinistry =
		event?.ministries
			.map((eventMinistry) => ({
				name: eventMinistry.name,
				teams: visibleTeams.filter(
					({ ministry: teamMinistry }) => teamMinistry === eventMinistry.name,
				),
			}))
			.filter((group) => group.teams.length > 0) ?? []
	const teamToSchedule = teams.find(({ team }) => team.id === roleToSchedule?.teamId)
	const selectEvent = (eventId: string) => {
		const selectedEvent = events.data?.find((event) => event.id === eventId)
		if (selectedEvent !== undefined) props.onEventChange(selectedEvent.churchId, eventId)
	}

	if (events.isLoading || planning.isLoading) {
		return (
			<LocalizationScope name="planning.status">
				<main className="mx-auto max-w-310 px-6 py-12">
					<Localized str="planning.loadingSchedule" />
				</main>
			</LocalizationScope>
		)
	}

	if (events.isError || planning.isError) {
		return (
			<LocalizationScope name="planning.status">
				<main className="mx-auto max-w-310 px-6 py-12 text-destructive">
					<Localized str="planning.unableToLoad" />
				</main>
			</LocalizationScope>
		)
	}

	if (event === undefined) {
		return (
			<LocalizationScope name="planning.status">
				<main className="mx-auto max-w-310 px-6 py-12">
					<Localized str="planning.noEvents" />
				</main>
			</LocalizationScope>
		)
	}

	return (
		<>
			<PlanningScheduleBoardView
				canEdit={canEditEvent}
				sessions={{
					...sessions,
					availableTeams,
					onAddTeam:
						selected && availableTeams?.length
							? async (team) => {
									const ministry =
										event.ministries.find((item) => item.ministryId === team.ministryId) ??
										(await scheduleMinistry.mutateAsync({
											event_id: event.id,
											ministryId: team.ministryId,
										}))
									await scheduleTeam.mutateAsync({
										event_ministry_id: ministry.id,
										teamId: team.id,
										sessionId: selected.id,
									})
									setMinistry("All ministries")
									setFilter("all")
								}
							: undefined,
				}}
				event={event}
				events={events.data ?? []}
				filter={filter}
				ministry={ministry}
				onFilterChange={setFilter}
				onEdit={() => setIsEditingEvent(true)}
				onMinistryChange={setMinistry}
				onSchedule={(teamId, roleName, replacementRequestId) =>
					setRoleToSchedule({ replacementRequestId, roleName, teamId })
				}
				onSelectedEventChange={selectEvent}
				selectedEventId={props.eventId}
				teamsByMinistry={teamsByMinistry}
				visibleTeamCount={visibleTeams.length}
			/>
			{isEditingEvent && canEditEvent ? (
				<EditEventDialog
					campuses={manageableCampuses}
					event={event}
					isPending={updateEvent.isPending}
					key={event.id}
					onClose={() => setIsEditingEvent(false)}
					onSave={async (input) => {
						try {
							await updateEvent.mutateAsync({ ...input, event_id: event.id })
							setIsEditingEvent(false)
						} catch {
							toast.error(unableToSaveEvent)
						}
					}}
				/>
			) : null}
			{roleToSchedule !== null && teamToSchedule !== undefined ? (
				<SchedulingDialog
					event={event}
					key={`${teamToSchedule.team.id}:${roleToSchedule.roleName}:${roleToSchedule.replacementRequestId ?? "assignment"}`}
					ministry={teamToSchedule.ministry}
					onClose={() => setRoleToSchedule(null)}
					roleName={roleToSchedule.roleName}
					replacementRequestId={roleToSchedule.replacementRequestId}
					team={teamToSchedule.team}
				/>
			) : null}
		</>
	)
}

export default PlanningScheduleBoard
