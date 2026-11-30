import { createFileRoute } from "@tanstack/react-router"

import { ChurchPicker } from "@/components/planning/church-picker"

export const Route = createFileRoute("/_authenticated/app/planning/")({
	component: ChurchPickerRoute,
})

function ChurchPickerRoute() {
	const { apiClient } = Route.useRouteContext()
	const dashboard = apiClient.getDashboard.useQuery()
	const events = apiClient.getCampusEvents.useQuery()
	const eventCountByChurchId = (events.data ?? []).reduce<Record<string, number>>(
		(counts, event) => ({ ...counts, [event.churchId]: (counts[event.churchId] ?? 0) + 1 }),
		{},
	)

	return (
		<ChurchPicker
			churches={dashboard.data?.churches ?? []}
			eventCountByChurchId={eventCountByChurchId}
			hasNoEvents={events.data?.length === 0}
			isError={dashboard.isError}
			isLoading={dashboard.isLoading}
		/>
	)
}
