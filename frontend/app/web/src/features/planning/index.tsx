import { useEventSessions } from "./use-event-sessions"
import { useState } from "react"
import { toast } from "sonner"

import type { CampusEventPlanningWithActions } from "@/api/client"
import type { ApiClient } from "@/api/client-types"
import { EditEventDialog } from "@/components/planning/edit-event-dialog"
import { PlanningScheduleBoard as PlanningScheduleBoardView } from "@/components/planning/planning-schedule-board"
import { EventOverview } from "@/components/planning/event-overview"
import type { SessionActions } from "@/components/planning/event-sessions/types"
import { SessionPlan } from "@/components/planning/session-plan"
import { TeamShift } from "@/components/planning/team-shift"
import type { ScheduleFilter } from "@/components/planning/planning-schedule-board/types"
import { SchedulingDialog } from "@/components/planning/scheduling-dialog"
import { Localized, LocalizationScope, useSimpleLocalizedString } from "@/localization"

/** Which part of an event is on screen. With neither, it is the whole event. */
export type PlanningScreen = { session?: string; team?: string }

export const PlanningScheduleBoard = (props: {
	apiClient: ApiClient
	churchId: string
	eventId: string
	sessionId?: string
	/** The team, as planned for that session, whose shift is open. */
	eventTeamId?: string
	onOpen: (screen: PlanningScreen) => void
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
	const teamTemplates = apiClient.getTeamTemplates.useQuery({ church_id: props.churchId })
	const addTeam = apiClient.addCampusEventTeam.useMutation()
	const copyTeams = apiClient.copyCampusEventTeams.useMutation()
	const setTeamShift = apiClient.setCampusEventTeamShift.useMutation()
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
		(session) => props.onOpen({ session }),
		canEditEvent,
	)
	const { selected } = sessions
	const campusAccess = event && permissions.data?.campuses[event.campusId]
	const canSchedule =
		permissions.data?.permissions.includes("schedule.manage") ||
		campusAccess?.permissions.includes("schedule.manage")
	const canScheduleTeam = (teamId: string) =>
		(canSchedule || campusAccess?.teams[teamId]?.permissions.includes("schedule.manage")) ?? false
	const teams =
		event?.ministries.flatMap((eventMinistry) =>
			eventMinistry.teams
				.filter((team) => !selected || !team.sessionId || team.sessionId === selected.id)
				.map((team) => ({
					ministry: eventMinistry.name,
					team,
				})),
		) ?? []
	const availableTeams =
		church?.ministries.flatMap((ministry) =>
			ministry.teams
				.filter(
					(team) =>
						canScheduleTeam(team.id) && !teams.some((planned) => planned.team.teamId === team.id),
				)
				.map((team) => ({ teamId: team.id, name: team.name, ministry: ministry.name })),
		) ?? []
	const teamOptions = availableTeams.flatMap((team) => [
		...(teamTemplates.data ?? [])
			.filter((template) => template.teamId === team.teamId)
			.map((template) => ({ ...team, templateId: template.id, name: template.name })),
		team,
	])
	// Only a single session's page offers the filters, so they hide nothing elsewhere.
	const visibleTeams = teams.filter(
		({ ministry: teamMinistry, team }) =>
			(event?.sessions?.length ?? 0) > 1 ||
			((ministry === "All ministries" || teamMinistry === ministry) &&
				(filter === "all" ||
					(filter === "attention" && team.confirmedAt === null) ||
					(filter === "confirmed" && team.confirmedAt !== null) ||
					(filter === "my-teams" && team.volunteers.length > 0))),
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

	const actions: SessionActions = {
		...sessions,
		teamOptions,
		onAddTeam: async (input) => {
			await addTeam.mutateAsync({ ...input, event_id: event.id })
			setMinistry("All ministries")
			setFilter("all")
		},
		onCopyTeams: async (input) => {
			await copyTeams.mutateAsync({ ...input, event_id: event.id })
			setMinistry("All ministries")
			setFilter("all")
		},
		onSetShift: async (input) => {
			await setTeamShift.mutateAsync({ ...input, event_id: event.id })
		},
	}
	const templateNames = new Map(teamTemplates.data?.map((template) => [template.id, template.name]))
	const openTeam = teams.find(({ team }) => team.id === props.eventTeamId)?.team
	const rosters = {
		event,
		onOpenShift: (team: string) => props.onOpen({ session: selected?.id, team }),
		onSchedule: (teamId: string, roleName: string, replacementRequestId?: string) =>
			setRoleToSchedule({ replacementRequestId, roleName, teamId }),
		sessions: actions,
		templateNames,
	}
	const header = {
		canEdit: canEditEvent,
		event,
		events: events.data ?? [],
		onEdit: () => setIsEditingEvent(true),
		onSelectedEventChange: selectEvent,
		selectedEventId: props.eventId,
	}
	const hasSeveralSessions = (event.sessions?.length ?? 0) > 1

	return (
		<>
			{!hasSeveralSessions ? (
				<PlanningScheduleBoardView
					{...header}
					{...rosters}
					filter={filter}
					ministry={ministry}
					onFilterChange={setFilter}
					onMinistryChange={setMinistry}
					teamsByMinistry={teamsByMinistry}
					visibleTeamCount={visibleTeams.length}
				/>
			) : selected === undefined ? (
				<EventOverview
					{...header}
					onOpenSession={(session) => props.onOpen({ session })}
					sessions={actions}
				/>
			) : openTeam ? (
				<TeamShift
					event={event}
					onBack={() => props.onOpen({ session: selected.id })}
					onSchedule={(roleName, replacementRequestId) =>
						rosters.onSchedule(openTeam.id, roleName, replacementRequestId)
					}
					onSetShift={canScheduleTeam(openTeam.teamId) ? actions.onSetShift : undefined}
					session={selected}
					team={openTeam}
					templateName={
						openTeam.teamTemplateId ? templateNames.get(openTeam.teamTemplateId) : undefined
					}
				/>
			) : (
				<SessionPlan
					{...rosters}
					onBack={() => props.onOpen({})}
					session={selected}
					teamsByMinistry={teamsByMinistry}
				/>
			)}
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
