import type { ReactNode } from "react"

export type DeleteConfirmationProps = {
	/** Shown when the server refuses because the record is still in use. */
	blockedMessage: ReactNode
	name: string
	onCancel: () => void
	onConfirm: () => Promise<void>
}
