import { createFileRoute } from "@tanstack/react-router"

import { ChurchUnavailable } from "@/components/structure/church-unavailable"
import { MinistriesPage } from "@/components/structure/ministries-page"
import type { MinistriesPageActions } from "@/components/structure/ministries-page/types"

export const Route = createFileRoute("/_authenticated/app/planning/$churchId/ministries")({
	component: MinistriesRoute,
})

function MinistriesRoute() {
	const { churchId } = Route.useParams()
	const { apiClient } = Route.useRouteContext()

	const dashboard = apiClient.getDashboard.useQuery()
	const permissions = apiClient.getChurchPermissions.useQuery({ church_id: churchId })
	const createMinistry = apiClient.createMinistry.useMutation()
	const renameMinistry = apiClient.renameMinistry.useMutation()
	const deleteMinistry = apiClient.deleteMinistry.useMutation()
	const createTeam = apiClient.createTeam.useMutation()
	const setLevel = apiClient.setMinistrySchedulingLevel.useMutation()

	const church = dashboard.data?.churches.find((candidate) => candidate.id === churchId)
	if (church === undefined) return dashboard.isLoading ? null : <ChurchUnavailable />

	const actions: MinistriesPageActions | undefined = permissions.data?.permissions.includes(
		"roles.manage",
	)
		? {
				onCreateMinistry: async (name) => {
					await createMinistry.mutateAsync({ church_id: churchId, name })
				},
				onCreateTeam: async (ministryId, name) => {
					await createTeam.mutateAsync({ church_id: churchId, ministry_id: ministryId, name })
				},
				onDeleteMinistry: async (ministryId) => {
					await deleteMinistry.mutateAsync({ church_id: churchId, ministry_id: ministryId })
				},
				onRenameMinistry: async (ministryId, name) => {
					await renameMinistry.mutateAsync({
						church_id: churchId,
						ministry_id: ministryId,
						name,
					})
				},
				onSetLevel: async (ministryId, level) => {
					await setLevel.mutateAsync({ ministry_id: ministryId, level })
				},
			}
		: undefined

	return <MinistriesPage actions={actions} church={church} />
}
