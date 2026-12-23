import { createFileRoute } from "@tanstack/react-router"

import { PlanningScheduleBoard } from "@/features/planning"

export const Route = createFileRoute("/_authenticated/app/planning/$churchId/events/$eventId/")({
	component: EventPlanningRoute,
	validateSearch: (search: Record<string, unknown>): { session?: string } =>
		typeof search.session === "string" && search.session ? { session: search.session } : {},
})

function EventPlanningRoute() {
	const { apiClient } = Route.useRouteContext()
	const { churchId, eventId } = Route.useParams()
	const navigate = Route.useNavigate()
	const { session } = Route.useSearch()

	return (
		<PlanningScheduleBoard
			apiClient={apiClient}
			churchId={churchId}
			eventId={eventId}
			key={eventId}
			sessionId={session}
			onSessionChange={(id) => void navigate({ search: { session: id }, resetScroll: false })}
			onEventChange={(churchId, nextEventId) =>
				void navigate({
					params: { churchId, eventId: nextEventId },
					to: "/app/planning/$churchId/events/$eventId",
				})
			}
		/>
	)
}
