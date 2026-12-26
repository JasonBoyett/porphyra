import type {
	ApiOperationInput,
	ApiOperationResponse,
	SeriesResponse,
	SessionTemplateDetails,
} from "@porphyra/frontend/api/types"
import type { TeamDraft, TeamFieldsProps, TeamTemplate } from "../series-editor/types"
import type { DashboardChurch } from "../church-events/types"
import type { SlotDraft, TemplateDraft } from "./template-drafts"

export type TemplateActions = {
	templates: SessionTemplateDetails[]
	/** Saved sessions following the linked template. Undefined while loading. */
	usage?: ApiOperationResponse<"getSessionTemplateUsage">
	/** `everyCampus` changes a church series for all campuses, not just this one. */
	onLink: (templateId: string | null, everyCampus: boolean) => Promise<void>
	canChangeEveryCampus?: boolean
	teamTemplates?: TeamTemplate[]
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
	teamTemplates?: TeamTemplate[]
	onClose: () => void
}
export type RemovalReviewProps = {
	usage: NonNullable<TemplateActions["usage"]>
	/** Names of the removed template sessions, by id. */
	names: Record<string, string>
}

export type TemplateSessionsProps = {
	draft: TemplateDraft
	selectedKey: string
	onSelect: (key: string) => void
	onChange: (draft: TemplateDraft) => void
	onRemove: (key: string) => void
}
export type SlotCrewsProps = {
	draft: TemplateDraft
	slotKey: string
	team: TeamDraft
	teamName: string
	onChange: (draft: TemplateDraft) => void
}
export type SlotFieldsProps = {
	slot: SlotDraft
	/** Names a team by its crew, such as "Morning Band". */
	teamLabel: NonNullable<TeamFieldsProps["label"]>
	/** Chooses the other sessions a team's people serve. */
	crews: NonNullable<TeamFieldsProps["extra"]>
	church: DashboardChurch
	teamTemplates?: TeamTemplate[]
	onChange: (changes: Partial<Omit<SlotDraft, "teams">>) => void
	onTeamsChange: (teams: TeamDraft[]) => void
	/** Missing when the template needs this session. */
	onRemove?: () => void
}
export type TemplateSummaryProps = {
	template: SessionTemplateDetails
	church: DashboardChurch
}
