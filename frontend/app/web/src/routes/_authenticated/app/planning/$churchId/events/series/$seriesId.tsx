import { createFileRoute } from "@tanstack/react-router"
import { SeriesDetails } from "@/components/planning/series-details"
import { seriesRefreshInterval } from "@/lib/series-reminders"

export const Route = createFileRoute(
	"/_authenticated/app/planning/$churchId/events/series/$seriesId",
)({
	component: SeriesRoute,
	validateSearch: (search: Record<string, unknown>): SeriesSearch => ({
		...(isInstant(search.occurrence) ? { occurrence: search.occurrence } : {}),
	}),
})

type SeriesSearch = {
	/** The instant of the date the person came here to plan. */
	occurrence?: string
}

const isInstant = (value: unknown): value is string =>
	typeof value === "string" && !Number.isNaN(Date.parse(value))

function SeriesRoute() {
	const { churchId, seriesId } = Route.useParams()
	const { occurrence } = Route.useSearch()
	const navigate = Route.useNavigate()
	const { apiClient } = Route.useRouteContext()
	const dashboard = apiClient.getDashboard.useQuery()
	const schedule = apiClient.getRecurringEvents.useQuery(
		{ church_id: churchId },
		{ refetchInterval: seriesRefreshInterval },
	)
	const teamTemplates = apiClient.getTeamTemplates.useQuery({ church_id: churchId })
	const events = apiClient.getCampusEvents.useQuery()
	const current = schedule.data?.series.find((item) => item.id === seriesId)
	const templateId = current?.sessionTemplateId
	const churchSeries = schedule.data?.churchSeries?.find(
		(item) => item.id === current?.churchSeriesId,
	)
	const saveChurchSeries = apiClient.saveChurchSeries.useMutation()
	const usage = apiClient.getSessionTemplateUsage.useQuery(
		{ church_id: churchId, template_id: templateId ?? "" },
		{ enabled: Boolean(templateId && schedule.data?.canManageTemplates) },
	)
	const link = apiClient.linkSessionTemplate.useMutation()
	const saveTemplate = apiClient.saveSessionTemplate.useMutation()
	const saveSeries = apiClient.saveRecurringEvent.useMutation()
	const editSeries = apiClient.editRecurringEvent.useMutation()
	const syncEvent = apiClient.syncRecurringEvent.useMutation()
	const saveOccurrence = apiClient.saveEventOccurrence.useMutation()

	return (
		<SeriesDetails
			// A new target date starts from a fresh page, so no stale editor stays open.
			key={`${seriesId}:${occurrence ?? ""}`}
			occurrence={occurrence}
			onCloseOccurrence={() => navigate({ search: {}, replace: true })}
			churchId={churchId}
			church={dashboard.data?.churches.find((church) => church.id === churchId)}
			series={schedule.data?.series.find((series) => series.id === seriesId)}
			churchWide={
				schedule.data?.canManageTemplates
					? {
							series: schedule.data.churchSeries ?? [],
							onSave: async (input) => {
								await saveChurchSeries.mutateAsync({ ...input, church_id: churchId })
							},
						}
					: undefined
			}
			templateActions={{
				templates: schedule.data?.templates ?? [],
				usage: usage.data,
				teamTemplates: teamTemplates.data,
				canChangeEveryCampus: Boolean(churchSeries && schedule.data?.canManageTemplates),
				onLink: async (templateId, everyCampus) => {
					if (everyCampus && churchSeries) {
						const { id, revision, ...fields } = churchSeries
						await saveChurchSeries.mutateAsync({
							...fields,
							id,
							expectedRevision: revision,
							sessionTemplateId: templateId,
							church_id: churchId,
						})
						// This campus follows the church again if it had its own.
						if (!current?.hasOwnTemplate) return
					}
					await link.mutateAsync({ series_id: seriesId, templateId })
				},
				onSave: schedule.data?.canManageTemplates
					? (input) => saveTemplate.mutateAsync({ ...input, church_id: churchId })
					: undefined,
			}}
			volunteers={schedule.data?.volunteers ?? []}
			events={(events.data ?? []).filter(
				(event) => event.churchId === churchId && event.recurringEventId === seriesId,
			)}
			isLoading={dashboard.isLoading || schedule.isLoading || events.isLoading}
			isError={dashboard.isError || schedule.isError || events.isError}
			onSaveSeries={async (input) => {
				await saveSeries.mutateAsync(input)
			}}
			onEditSeries={(input) => editSeries.mutateAsync(input)}
			onSyncEvent={async (input) => {
				await syncEvent.mutateAsync(input)
			}}
			onSaveOccurrence={async (input) => {
				await saveOccurrence.mutateAsync(input)
			}}
		/>
	)
}
