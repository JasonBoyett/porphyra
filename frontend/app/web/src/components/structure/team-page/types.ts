import type { ApiOperationResponse } from "@porphyra/frontend/api/types"

import type { TeamTemplatesProps } from "@/components/structure/team-templates/types"
import type { ChurchWorkspaceChurch } from "@/components/church-workspace/types"

export type TeamDetail = ApiOperationResponse<"getTeam">

/** Defined only when the viewer may change the church's structure. */
export type TeamPageActions = {
	onDelete: () => Promise<void>
	onRename: (name: string) => Promise<void>
}

export type TeamPageProps = {
	actions?: TeamPageActions
	church: ChurchWorkspaceChurch
	isError: boolean
	isLoading: boolean
	team?: TeamDetail
	templates: TeamTemplatesProps
}
