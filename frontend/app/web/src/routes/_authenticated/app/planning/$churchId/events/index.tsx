import { createFileRoute } from "@tanstack/react-router"

import { ChurchEvents } from "@/components/planning/church-events"
import { seriesRefreshInterval } from "@/lib/series-reminders"
import { Localized, LocalizationScope } from "@/localization"

export const Route = createFileRoute("/_authenticated/app/planning/$churchId/events/")({
	component: ChurchEventsRoute,
})

function ChurchEventsRoute() {
	const { churchId } = Route.useParams()
	const { apiClient } = Route.useRouteContext()
	const events = apiClient.getCampusEvents.useQuery()
	const recurring = apiClient.getRecurringEvents.useQuery(
		{ church_id: churchId },
		{ refetchInterval: seriesRefreshInterval },
	)
	const teamTemplates = apiClient.getTeamTemplates.useQuery({ church_id: churchId })
	const saveSeries = apiClient.saveRecurringEvent.useMutation()
	const editSeries = apiClient.editRecurringEvent.useMutation()
	const saveChurchSeries = apiClient.saveChurchSeries.useMutation()
	const syncEvent = apiClient.syncRecurringEvent.useMutation()
	const saveOccurrence = apiClient.saveEventOccurrence.useMutation()
	const dashboard = apiClient.getDashboard.useQuery()
	const permissions = apiClient.getChurchPermissions.useQuery({ church_id: churchId })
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
					isLoading={events.isLoading || recurring.isLoading}
					recurring={recurring.data}
					teamTemplates={teamTemplates.data}
					recurringError={recurring.isError}
					onSaveSeries={async (input) => {
						await saveSeries.mutateAsync(input)
					}}
					onEditSeries={(input) => editSeries.mutateAsync(input)}
					onSaveChurchSeries={async (input) => {
						await saveChurchSeries.mutateAsync({ ...input, church_id: churchId })
					}}
					onSyncEvent={async (input) => {
						await syncEvent.mutateAsync(input)
					}}
					onSaveOccurrence={async (input) => {
						await saveOccurrence.mutateAsync(input)
					}}
					manageableCampusIds={manageableCampusIds}
				/>
			)}
		</LocalizationScope>
	)
}
