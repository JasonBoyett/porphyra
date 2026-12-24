import { createFileRoute } from "@tanstack/react-router"

import { ChurchUnavailable } from "@/components/structure/church-unavailable"
import { TeamPage } from "@/components/structure/team-page"
import type { TeamPageActions } from "@/components/structure/team-page/types"

export const Route = createFileRoute("/_authenticated/app/planning/$churchId/teams/$teamId")({
	component: TeamRoute,
})

function TeamRoute() {
	const { churchId, teamId } = Route.useParams()
	const { apiClient } = Route.useRouteContext()
	const navigate = Route.useNavigate()

	const dashboard = apiClient.getDashboard.useQuery()
	const permissions = apiClient.getChurchPermissions.useQuery({ church_id: churchId })
	const team = apiClient.getTeam.useQuery({ church_id: churchId, team_id: teamId })
	const templates = apiClient.getTeamTemplates.useQuery({ church_id: churchId })
	const saveTemplate = apiClient.saveTeamTemplate.useMutation()
	const deleteTemplate = apiClient.deleteTeamTemplate.useMutation()
	const renameTeam = apiClient.renameTeam.useMutation()
	const deleteTeam = apiClient.deleteTeam.useMutation()

	const church = dashboard.data?.churches.find((candidate) => candidate.id === churchId)
	if (church === undefined) return dashboard.isLoading ? null : <ChurchUnavailable />

	const actions: TeamPageActions | undefined = permissions.data?.permissions.includes(
		"roles.manage",
	)
		? {
				onDelete: async () => {
					await deleteTeam.mutateAsync({ church_id: churchId, team_id: teamId })
					await navigate({ params: { churchId }, to: "/app/planning/$churchId/ministries" })
				},
				onRename: async (name) => {
					await renameTeam.mutateAsync({ church_id: churchId, name, team_id: teamId })
				},
			}
		: undefined

	return (
		<TeamPage
			actions={actions}
			church={church}
			isError={team.isError}
			isLoading={team.isLoading}
			team={team.data}
			templates={{
				templates: (templates.data ?? []).filter((template) => template.teamId === teamId),
				actions: permissions.data?.permissions.includes("schedule.manage")
					? {
							onSave: async (input) => {
								await saveTemplate.mutateAsync({ ...input, church_id: churchId, teamId })
							},
							onDelete: async (template_id) => {
								await deleteTemplate.mutateAsync({ church_id: churchId, template_id })
							},
						}
					: undefined,
			}}
		/>
	)
}
