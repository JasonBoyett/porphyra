import { CloneSession } from "./clone-session"
import { DeleteSession } from "./delete-session"
import { SessionEditor } from "./session-editor"
import type { SessionDialogsProps } from "./types"

/** Whichever session form is open. */
export function SessionDialogs({
	event,
	dialog,
	onClose,
	onSave,
	onClone,
	onDelete,
}: SessionDialogsProps) {
	if (!dialog) return null
	if (dialog.kind === "clone") {
		return (
			onClone && (
				<CloneSession event={event} onClone={onClone} onClose={onClose} session={dialog.session} />
			)
		)
	}
	if (dialog.kind === "delete") {
		return (
			onDelete && (
				<DeleteSession
					event={event}
					onClose={onClose}
					onDelete={onDelete}
					session={dialog.session}
				/>
			)
		)
	}
	return (
		onSave && (
			<SessionEditor
				event={event}
				onClose={onClose}
				onSave={onSave}
				session={dialog.kind === "edit" ? dialog.session : undefined}
			/>
		)
	)
}
