import { createFileRoute } from "@tanstack/react-router"

import { PlanningScheduleBoard, type PlanningScreen } from "@/features/planning"

export const Route = createFileRoute("/_authenticated/app/planning/$churchId/events/$eventId/")({
	component: EventPlanningRoute,
	validateSearch: (search: Record<string, unknown>): PlanningScreen => ({
		...(typeof search.session === "string" && search.session && { session: search.session }),
		...(typeof search.team === "string" && search.team && { team: search.team }),
	}),
})

function EventPlanningRoute() {
	const { apiClient } = Route.useRouteContext()
	const { churchId, eventId } = Route.useParams()
	const navigate = Route.useNavigate()
	const { session, team } = Route.useSearch()

	return (
		<PlanningScheduleBoard
			apiClient={apiClient}
			churchId={churchId}
			eventId={eventId}
			key={eventId}
			sessionId={session}
			eventTeamId={team}
			onOpen={(screen) => void navigate({ search: screen })}
			onEventChange={(churchId, nextEventId) =>
				void navigate({
					params: { churchId, eventId: nextEventId },
					to: "/app/planning/$churchId/events/$eventId",
				})
			}
		/>
	)
}
