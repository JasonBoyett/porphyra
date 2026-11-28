import { createFileRoute } from "@tanstack/react-router"

import { ChurchPicker } from "@/components/planning/church-picker"

export const Route = createFileRoute("/_authenticated/app/planning/")({
	component: ChurchPickerRoute,
})

function ChurchPickerRoute() {
	const { apiClient } = Route.useRouteContext()
	const dashboard = apiClient.getDashboard.useQuery()
	const events = apiClient.getCampusEvents.useQuery()

	return (
		<ChurchPicker
			churches={dashboard.data?.churches ?? []}
			hasNoEvents={events.data?.length === 0}
			isError={dashboard.isError}
			isLoading={dashboard.isLoading}
		/>
	)
}
