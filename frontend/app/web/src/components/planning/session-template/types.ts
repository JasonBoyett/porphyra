import type {
	ApiOperationInput,
	ApiOperationResponse,
	SeriesResponse,
	SessionTemplateDetails,
} from "@porphyra/frontend/api/types"
import type { DashboardChurch } from "../church-events/types"

export type TemplateActions = {
	templates: SessionTemplateDetails[]
	/** Saved sessions following the linked template. Undefined while loading. */
	usage?: ApiOperationResponse<"getSessionTemplateUsage">
	onLink: (templateId: string | null) => Promise<void>
	onSave?: (
		input: Omit<ApiOperationInput<"saveSessionTemplate">, "church_id">,
	) => Promise<SessionTemplateDetails>
}

export type SessionTemplateProps = TemplateActions & {
	series: SeriesResponse
	church: DashboardChurch
}
export type TemplateEditorProps = {
	series: SeriesResponse
	church: DashboardChurch
	template?: SessionTemplateDetails
	onSave: NonNullable<TemplateActions["onSave"]>
	usage?: TemplateActions["usage"]
	onClose: () => void
}
export type RemovalReviewProps = {
	usage: NonNullable<TemplateActions["usage"]>
	/** Names of the removed template sessions, by id. */
	names: Record<string, string>
}
