import { createFileRoute } from "@tanstack/react-router"

import { EventSetup } from "@/components/planning/event-setup"
import { Localized, LocalizationScope } from "@/localization"

export const Route = createFileRoute("/_authenticated/app/planning/churches/$churchId/events/new")({
	component: NewEventRoute,
})

function NewEventRoute() {
	const { churchId } = Route.useParams()
	const navigate = Route.useNavigate()
	const { apiClient } = Route.useRouteContext()
	const dashboard = apiClient.getDashboard.useQuery()
	const permissions = apiClient.getChurchPermissions.useQuery({ church_id: churchId })
	const createDraft = apiClient.createCampusEventDraft.useMutation()
	const church = dashboard.data?.churches.find((candidate) => candidate.id === churchId)
	const manageableChurch =
		church === undefined || permissions.data === undefined
			? undefined
			: {
					...church,
					campuses: church.campuses.filter(
						(campus) =>
							permissions.data.permissions.includes("events.manage") ||
							permissions.data.campuses[campus.id]?.permissions.includes("events.manage"),
					),
				}

	return (
		<LocalizationScope name="planning.event-setup">
			{manageableChurch === undefined ? (
				<main className="mx-auto max-w-4xl px-6 py-12 text-muted-foreground">
					<Localized str="planning.loadingChurch" />
				</main>
			) : (
				<EventSetup
					church={manageableChurch}
					isPending={createDraft.isPending}
					onCreate={async (input) => {
						const draft = await createDraft.mutateAsync({ ...input, churchId })
						await navigate({
							params: { churchId, eventId: draft.id },
							search: { step: "ministries" },
							to: "/app/planning/churches/$churchId/events/$eventId/setup",
						})
					}}
					onPublish={async () => undefined}
					onSaveDetails={async () => undefined}
					onSaveMinistries={async () => undefined}
					onSaveTeams={async () => undefined}
					onStepChange={() => undefined}
					step="details"
				/>
			)}
		</LocalizationScope>
	)
}
