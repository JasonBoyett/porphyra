export type ShiftDraft = {
	key: string
	id?: string | null
	name: string
	sessionKeys: string[]
	teamIds: string[]
}

export type ShiftEditorProps = {
	sessions: { key: string; name: string }[]
	teams: { id: string; name: string }[]
	shifts: ShiftDraft[]
	onChange: (shifts: ShiftDraft[]) => void
}
