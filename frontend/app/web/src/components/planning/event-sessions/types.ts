import type { ReactNode } from "react"
import type {
	ApiOperationInput,
	ApiOperationResponse,
	EventSessionResponse,
} from "@porphyra/frontend/api/types"
import type { SessionPlan } from "./layout"

type Event = ApiOperationResponse<"getCampusEventPlanning">
type SaveSession = Omit<ApiOperationInput<"saveCampusEventSession">, "event_id">
type CloneSession = Omit<ApiOperationInput<"cloneCampusEventSession">, "event_id">
type AddTeam = Omit<ApiOperationInput<"addCampusEventTeam">, "event_id">
type CopyTeams = Omit<ApiOperationInput<"copyCampusEventTeams">, "event_id">
type SetTeamShift = Omit<ApiOperationInput<"setCampusEventTeamShift">, "event_id">

export type TeamOption = {
	teamId: string
	templateId?: string
	/** The template's name, or the team's when it starts empty. */
	name: string
	ministry: string
}

/** What the viewer may do with an event's sessions. Missing actions are not allowed. */
export type EventSessionsProps = {
	event: Event
	/** The session on screen. An event with several opens on none of them. */
	selected?: EventSessionResponse
	onSave?: (input: SaveSession) => Promise<void>
	onClone?: (input: CloneSession) => Promise<void>
	/** Offered only for sessions that have not started. */
	onDelete?: (sessionId: string) => Promise<void>
	onConfirm?: (sessionId: string) => Promise<void>
	onAcknowledgeDoors?: () => Promise<void>
	teamOptions?: TeamOption[]
	onAddTeam?: (input: AddTeam) => Promise<void>
	/** Sets sessions up like another one, without its people. */
	onCopyTeams?: (input: CopyTeams) => Promise<void>
	/** Chooses which sessions one team's crew serves together. */
	onSetShift?: (input: SetTeamShift) => Promise<void>
}

export type SessionActions = Omit<EventSessionsProps, "event">

export type CopySource = {
	session: EventSessionResponse
	teamNames: string[]
}

export type SessionAction = "clone" | "edit" | "delete"

export type SessionMenuActions = (action: SessionAction, session: EventSessionResponse) => void

export type OpenSessionDialog =
	{ kind: "add" } | { kind: SessionAction; session: EventSessionResponse }

export type SessionMenuProps = {
	kind: "context" | "dropdown"
	event: SessionPlan
	session: EventSessionResponse
	menu: SessionMenuActions
}

export type SessionRowProps = {
	event: SessionPlan
	session: EventSessionResponse
	/** Set only where choosing a row selects it, rather than opening its screen. */
	isSelected?: boolean
	onOpen?: () => void
	/** Missing when the viewer may only look. */
	menu?: SessionMenuActions
	/** What to say about the session at the end of its line. */
	details?: ReactNode
}

export type SessionListProps = {
	event: SessionPlan
	selectedId?: string
	onOpen?: (sessionId: string) => void
	menu?: SessionMenuActions
	/** Names a day by its offset. Without it, days are shown as dates. */
	dayLabel?: (dayOffset: number) => string
	details?: (session: EventSessionResponse) => ReactNode
	onAdd?: () => void
}

export type SessionDialogsProps = Pick<
	EventSessionsProps,
	"event" | "onSave" | "onClone" | "onDelete"
> & {
	dialog: OpenSessionDialog | null
	onClose: () => void
}

export type AddTeamToSessionProps = Pick<
	EventSessionsProps,
	"event" | "teamOptions" | "onAddTeam" | "onCopyTeams"
> & { session: EventSessionResponse }

export type SessionNoticeProps = Pick<EventSessionsProps, "onConfirm"> & {
	session: EventSessionResponse
}

export type SessionEditorProps = {
	event: Event
	session?: EventSessionResponse
	onClose: () => void
	onSave: NonNullable<EventSessionsProps["onSave"]>
}

export type CloneSessionProps = {
	event: Event
	session: EventSessionResponse
	onClose: () => void
	onClone: NonNullable<EventSessionsProps["onClone"]>
}

export type DeleteSessionProps = {
	event: Event
	session: EventSessionResponse
	onClose: () => void
	onDelete: NonNullable<EventSessionsProps["onDelete"]>
}
