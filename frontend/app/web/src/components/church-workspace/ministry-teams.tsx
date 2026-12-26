import { Users } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { ComputedText, Localized } from "@/localization"
import { AddNameForm } from "./add-name-form"
import type { ChurchWorkspaceMinistry } from "./types"

type MinistryTeamsProps = {
	ministry: ChurchWorkspaceMinistry
	onCreateTeam: (name: string) => Promise<void>
}

export const MinistryTeams = ({ ministry, onCreateTeam }: MinistryTeamsProps) => (
	<section className="flex flex-col gap-3 rounded-xl border p-4">
		<h3 className="flex items-center gap-2 font-semibold">
			<Users aria-hidden="true" className="size-4 text-primary" />
			<ComputedText value={ministry.name} />
		</h3>

		{ministry.teams.length === 0 ? (
			<p className="text-sm text-muted-foreground">
				<Localized str="churchWorkspace.noTeams" />
			</p>
		) : (
			<ul className="flex flex-wrap gap-2">
				{ministry.teams.map((team) => (
					<li key={team.id}>
						<Badge variant="secondary">
							<ComputedText value={team.name} />
						</Badge>
					</li>
				))}
			</ul>
		)}

		<AddNameForm
			errorMessage={<Localized str="churchWorkspace.unableToCreateTeam" />}
			id={`workspace-new-team-${ministry.id}`}
			label={<Localized str="churchWorkspace.newTeamName" values={{ ministry: ministry.name }} />}
			onSubmit={onCreateTeam}
			submitLabel={<Localized str="churchWorkspace.addTeam" />}
		/>
	</section>
)
