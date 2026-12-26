import { createFileRoute } from "@tanstack/react-router"

import { openingSession } from "@/components/planning/event-sessions/layout"
import { useEventSessions } from "@/features/planning/use-event-sessions"
import { EventSetup } from "@/components/planning/event-setup"
import type { EventSetupStep } from "@/components/planning/event-setup/types"
import { Localized, LocalizationScope } from "@/localization"

const eventSetupSteps = new Set<EventSetupStep>(["details", "ministries", "teams"])

export const Route = createFileRoute(
	"/_authenticated/app/planning/$churchId/events/$eventId/setup",
)({
	component: DraftEventSetupRoute,
	validateSearch: (
		search: Record<string, unknown>,
	): { step: EventSetupStep; session?: string } => ({
		...(typeof search.session === "string" && search.session ? { session: search.session } : {}),
		step:
			typeof search.step === "string" && eventSetupSteps.has(search.step as EventSetupStep)
				? (search.step as EventSetupStep)
				: "details",
	}),
})

function DraftEventSetupRoute() {
	const { churchId, eventId } = Route.useParams()
	const { step, session } = Route.useSearch()
	const navigate = Route.useNavigate()
	const { apiClient } = Route.useRouteContext()
	const dashboard = apiClient.getDashboard.useQuery()
	const permissions = apiClient.getChurchPermissions.useQuery({ church_id: churchId })
	const draftQuery = apiClient.getCampusEventPlanning.useQuery({ event_id: eventId })
	const updateDetails = apiClient.updateCampusEventDraft.useMutation()
	const updateStructure = apiClient.updateCampusEventDraftStructure.useMutation()
	const publishEvent = apiClient.publishCampusEvent.useMutation()
	const church = dashboard.data?.churches.find((candidate) => candidate.id === churchId)
	const manageableChurch =
		church === undefined || permissions.data === undefined
			? undefined
			: {
					...church,
					campuses: church.campuses.filter(
						(campus) =>
							permissions.data.permissions.includes("events.manage") ||
							permissions.data.campuses[campus.id]?.permissions.includes("events.manage"),
					),
				}
	const draft = draftQuery.data
	const sessions = useEventSessions(
		apiClient,
		draft,
		session,
		// Setup lists every session on one page, so a new one needs no opening.
		() => {},
		manageableChurch?.campuses.some((campus) => campus.id === draft?.campusId) ?? false,
	)
	const isPending = updateDetails.isPending || updateStructure.isPending || publishEvent.isPending

	if (manageableChurch === undefined || draft === undefined) {
		return (
			<LocalizationScope name="planning.event-setup">
				<main className="mx-auto max-w-4xl px-6 py-12 text-muted-foreground">
					<Localized str="planning.loadingChurch" />
				</main>
			</LocalizationScope>
		)
	}

	const opening = openingSession(draft)
	// The setup checklist edits the session the event opens with. Other rosters are managed on the planning board.
	const openingMinistries = draft.ministries.map((ministry) => ({
		...ministry,
		teams: ministry.teams.filter((team) => !team.sessionId || team.sessionId === opening?.id),
	}))
	const navigateToStep = (nextStep: EventSetupStep) =>
		navigate({
			params: { churchId, eventId },
			search: { step: nextStep },
			to: "/app/planning/$churchId/events/$eventId/setup",
		})

	return (
		<LocalizationScope name="planning.event-setup">
			<EventSetup
				church={manageableChurch}
				draft={{ ...draft, ministries: openingMinistries }}
				sessions={sessions}
				isPending={isPending}
				mode="edit"
				onPublish={async () => {
					await publishEvent.mutateAsync({ event_id: eventId })
					await navigate({
						params: { churchId, eventId },
						to: "/app/planning/$churchId/events/$eventId",
						search: { session },
					})
				}}
				onSaveDetails={async (input) => {
					await updateDetails.mutateAsync({ ...input, event_id: eventId })
					await navigateToStep("ministries")
				}}
				onSaveMinistries={async (ministryIds) => {
					await updateStructure.mutateAsync({
						event_id: eventId,
						ministries: ministryIds.map((ministryId) => ({
							ministryId,
							teamIds:
								openingMinistries
									.find((ministry) => ministry.ministryId === ministryId)
									?.teams.map((team) => team.teamId) ?? [],
						})),
					})
					await navigateToStep("teams")
				}}
				onSaveTeams={async (teamIdsByMinistryId) => {
					await updateStructure.mutateAsync({
						event_id: eventId,
						ministries: draft.ministries.map((ministry) => ({
							ministryId: ministry.ministryId,
							teamIds: teamIdsByMinistryId[ministry.ministryId] ?? [],
						})),
					})
				}}
				onStepChange={(nextStep) => void navigateToStep(nextStep)}
				step={step}
			/>
		</LocalizationScope>
	)
}
