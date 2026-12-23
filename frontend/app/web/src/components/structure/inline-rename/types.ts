export type InlineRenameProps = {
	id: string
	name: string
	onCancel: () => void
	onSave: (name: string) => Promise<void>
}
