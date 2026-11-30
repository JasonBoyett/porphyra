import { createFileRoute } from "@tanstack/react-router"

import { ChurchEvents } from "@/components/planning/church-events"
import { Localized, LocalizationScope } from "@/localization"

export const Route = createFileRoute("/_authenticated/app/planning/churches/$churchId/")({
	component: ChurchEventsRoute,
})

function ChurchEventsRoute() {
	const { churchId } = Route.useParams()
	const { apiClient } = Route.useRouteContext()
	const events = apiClient.getCampusEvents.useQuery()
	const dashboard = apiClient.getDashboard.useQuery()
	const permissions = apiClient.getChurchPermissions.useQuery({ church_id: churchId })
	const createEvent = apiClient.createCampusEvent.useMutation()
	const church = dashboard.data?.churches.find((candidate) => candidate.id === churchId)
	const churchEvents = (events.data ?? [])
		.filter((event) => event.churchId === churchId)
		.sort((left, right) => left.startsAt.localeCompare(right.startsAt))
	const churchCanManageEvents = permissions.data?.permissions.includes("events.manage") ?? false
	const manageableCampusIds = new Set(
		(church?.campuses ?? [])
			.filter(
				(campus) =>
					churchCanManageEvents ||
					permissions.data?.campuses[campus.id]?.permissions.includes("events.manage"),
			)
			.map((campus) => campus.id),
	)

	return (
		<LocalizationScope name="planning">
			{church === undefined ? (
				<main className="mx-auto max-w-5xl px-6 py-12 text-muted-foreground">
					<Localized str="planning.loadingChurch" />
				</main>
			) : (
				<ChurchEvents
					church={church}
					events={churchEvents}
					isCreatingEvent={createEvent.isPending}
					isLoading={events.isLoading}
					manageableCampusIds={manageableCampusIds}
					onCreateEvent={createEvent.mutateAsync}
				/>
			)}
		</LocalizationScope>
	)
}
