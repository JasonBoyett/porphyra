import { createFileRoute } from "@tanstack/react-router"

import { Dashboard } from "@/components/dashboard"

export const Route = createFileRoute("/_authenticated/app/")({
	component: DashboardRoute,
})

function DashboardRoute() {
	const { apiClient } = Route.useRouteContext()
	const dashboard = apiClient.getDashboard.useQuery()

	return <Dashboard viewerName={dashboard.data?.viewer.name} />
}
