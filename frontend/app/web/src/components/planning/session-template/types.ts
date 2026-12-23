import type {
	ApiOperationInput,
	SeriesResponse,
	SessionTemplateDetails,
} from "@porphyra/frontend/api/types"

export type TemplateActions = {
	templates: SessionTemplateDetails[]
	onLink: (templateId: string | null) => Promise<void>
	onSave?: (
		input: Omit<ApiOperationInput<"saveSessionTemplate">, "church_id">,
	) => Promise<SessionTemplateDetails>
}

export type SessionTemplateProps = TemplateActions & { series: SeriesResponse }
export type TemplateEditorProps = {
	series: SeriesResponse
	template?: SessionTemplateDetails
	onSave: NonNullable<TemplateActions["onSave"]>
	onClose: () => void
}
