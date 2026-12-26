import { Building2, Users } from "lucide-react"

import { NextStepsCard } from "./next-steps-card"
import type { ChurchWorkspaceViewProps } from "./types"
import { CampusListCard, SummaryCard } from "./workspace-sections"

export const MultiCampusChurchView = ({ actions, church, showSetup }: ChurchWorkspaceViewProps) => {
	return (
		<>
			<section className="grid gap-4 sm:grid-cols-2">
				<SummaryCard
					churchId={church.id}
					destination="campuses"
					icon={<Building2 />}
					label="churchWorkspace.campuses"
					value={church.campuses.length}
				/>
				<SummaryCard
					churchId={church.id}
					destination="ministries"
					icon={<Users />}
					label="churchWorkspace.ministries"
					value={church.ministries.length}
				/>
			</section>

			<section className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
				<CampusListCard
					campuses={church.campuses}
					description="churchWorkspace.campusDescription"
					title="churchWorkspace.campusTitle"
				/>
				<NextStepsCard actions={actions} church={church} showSetup={showSetup} />
			</section>
		</>
	)
}
