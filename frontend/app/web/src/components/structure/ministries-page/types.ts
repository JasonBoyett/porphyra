import type { ApiOperationInput } from "@porphyra/frontend/api/types"

import type {
	ChurchWorkspaceChurch,
	ChurchWorkspaceMinistry,
} from "@/components/church-workspace/types"

export type SchedulingLevel = ApiOperationInput<"setMinistrySchedulingLevel">["level"]

/** Defined only when the viewer may change the church's structure. */
export type MinistriesPageActions = {
	onCreateMinistry: (name: string) => Promise<void>
	onCreateTeam: (ministryId: string, name: string) => Promise<void>
	onDeleteMinistry: (ministryId: string) => Promise<void>
	onRenameMinistry: (ministryId: string, name: string) => Promise<void>
	onSetLevel: (ministryId: string, level: SchedulingLevel) => Promise<void>
}

export type MinistriesPageProps = {
	actions?: MinistriesPageActions
	church: ChurchWorkspaceChurch
}

export type MinistryCardProps = {
	actions?: MinistriesPageActions
	churchId: string
	ministry: ChurchWorkspaceMinistry
}
