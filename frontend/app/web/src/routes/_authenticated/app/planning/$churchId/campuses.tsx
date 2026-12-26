import { createFileRoute } from "@tanstack/react-router"

import { CampusesPage } from "@/components/structure/campuses-page"
import type { CampusesPageActions } from "@/components/structure/campuses-page/types"
import { ChurchUnavailable } from "@/components/structure/church-unavailable"

export const Route = createFileRoute("/_authenticated/app/planning/$churchId/campuses")({
	component: CampusesRoute,
})

function CampusesRoute() {
	const { churchId } = Route.useParams()
	const { apiClient } = Route.useRouteContext()

	const dashboard = apiClient.getDashboard.useQuery()
	const permissions = apiClient.getChurchPermissions.useQuery({ church_id: churchId })
	const createCampus = apiClient.createCampus.useMutation()
	const updateCampus = apiClient.updateCampus.useMutation()
	const deleteCampus = apiClient.deleteCampus.useMutation()
	const setPrimary = apiClient.setPrimaryCampus.useMutation()

	const church = dashboard.data?.churches.find((candidate) => candidate.id === churchId)
	if (church === undefined) return dashboard.isLoading ? null : <ChurchUnavailable />

	const actions: CampusesPageActions | undefined = permissions.data?.permissions.includes(
		"roles.manage",
	)
		? {
				onCreate: async (input) => {
					await createCampus.mutateAsync({ ...input, church_id: churchId })
				},
				onDelete: async (campusId) => {
					await deleteCampus.mutateAsync({ campus_id: campusId, church_id: churchId })
				},
				onMakePrimary: async (campusId) => {
					await setPrimary.mutateAsync({ church_id: churchId, primaryCampusId: campusId })
				},
				onUpdate: async (campusId, input) => {
					await updateCampus.mutateAsync({ ...input, campus_id: campusId, church_id: churchId })
				},
			}
		: undefined

	return <CampusesPage actions={actions} church={church} />
}
