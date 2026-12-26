import { useState } from "react"
import { SeriesEditor } from "@/components/planning/series-editor"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Localized } from "@/localization"
import { CampusDetailsDialog } from "./campus-details-dialog"
import { MinistriesDialog } from "./ministries-dialog"
import { NextStep } from "./next-step"
import { PlanEventDialog } from "./plan-event-dialog"
import type { ChurchWorkspaceViewProps } from "./types"

type OpenDialog = "campus" | "event" | "ministries" | "series" | null

export const NextStepsCard = ({ actions, church, showSetup }: ChurchWorkspaceViewProps) => {
	const single = church.campuses.length === 1
	const review = single ? "churchWorkspace.nextLocation" : "churchWorkspace.nextCampus"
	const edit = single ? "churchWorkspace.editLocation" : "churchWorkspace.editCampuses"
	const [openDialog, setOpenDialog] = useState<OpenDialog>(null)
	const closeDialog = () => setOpenDialog(null)
	const { onCreateEvent, onCreateMinistry, onCreateTeam, onUpdateCampus } = actions
	const canPlanEvent = onCreateEvent !== undefined && actions.eventCampuses.length > 0
	const canManageMinistries = onCreateMinistry !== undefined && onCreateTeam !== undefined

	return (
		<Card>
			<CardHeader>
				<CardTitle className="font-serif text-2xl">
					<Localized
						str={showSetup ? "churchWorkspace.nextTitle" : "churchWorkspace.quickActions"}
					/>
				</CardTitle>
				{showSetup && (
					<CardDescription>
						<Localized str="churchWorkspace.nextDescription" />
					</CardDescription>
				)}
			</CardHeader>

			<CardContent className="flex flex-col gap-3">
				<NextStep
					number={showSetup ? 1 : undefined}
					onSelect={onUpdateCampus && (() => setOpenDialog("campus"))}
					text={showSetup ? review : edit}
				/>
				<NextStep
					number={showSetup ? 2 : undefined}
					onSelect={canManageMinistries ? () => setOpenDialog("ministries") : undefined}
					text={showSetup ? "churchWorkspace.nextTeam" : "churchWorkspace.manageTeams"}
				/>
				<NextStep
					number={showSetup ? 3 : undefined}
					onSelect={canPlanEvent ? () => setOpenDialog("event") : undefined}
					text={showSetup ? "churchWorkspace.nextEvent" : "churchWorkspace.eventDialogTitle"}
				/>
				{actions.onCreateSeries && actions.eventCampuses.length > 0 && (
					<NextStep
						number={showSetup ? 4 : undefined}
						text="series.create"
						onSelect={() => setOpenDialog("series")}
					/>
				)}
			</CardContent>
			{openDialog === "series" && actions.onCreateSeries && (
				<SeriesEditor
					church={church}
					campuses={actions.eventCampuses}
					onClose={closeDialog}
					onSave={actions.onCreateSeries}
				/>
			)}

			{openDialog === "campus" && onUpdateCampus && (
				<CampusDetailsDialog
					campuses={church.campuses}
					onClose={closeDialog}
					onSave={onUpdateCampus}
				/>
			)}

			{openDialog === "ministries" && onCreateMinistry && onCreateTeam && (
				<MinistriesDialog
					ministries={church.ministries}
					onClose={closeDialog}
					onCreateMinistry={onCreateMinistry}
					onCreateTeam={onCreateTeam}
				/>
			)}

			{openDialog === "event" && onCreateEvent && (
				<PlanEventDialog
					campuses={actions.eventCampuses}
					onClose={closeDialog}
					onCreate={onCreateEvent}
				/>
			)}
		</Card>
	)
}
