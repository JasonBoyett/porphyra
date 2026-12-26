import type { ApiOperationInput } from "@porphyra/frontend/api/types"

import type { TeamTemplate } from "@/components/planning/series-editor/types"

export type TeamTemplateInput = Omit<ApiOperationInput<"saveTeamTemplate">, "church_id" | "teamId">

/** Defined only when the viewer may schedule this team. */
export type TeamTemplateActions = {
	onSave: (input: TeamTemplateInput) => Promise<void>
	onDelete: (templateId: string) => Promise<void>
}

export type TeamTemplatesProps = {
	templates: TeamTemplate[]
	actions?: TeamTemplateActions
}

export type TeamTemplateEditorProps = {
	template?: TeamTemplate
	onClose: () => void
	onSave: TeamTemplateActions["onSave"]
}
