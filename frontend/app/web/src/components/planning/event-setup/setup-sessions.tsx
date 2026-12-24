import { useState } from "react"

import { SessionDialogs } from "../event-sessions/session-dialogs"
import { SessionList } from "../event-sessions/session-list"
import type { EventSessionsProps, OpenSessionDialog } from "../event-sessions/types"

/** The sessions of an event that is still being set up. */
export function SetupSessions({ event, onSave, onClone, onDelete }: EventSessionsProps) {
	const [dialog, setDialog] = useState<OpenSessionDialog | null>(null)
	const canChange = onSave && onClone && onDelete

	return (
		<>
			<SessionList
				event={event}
				menu={canChange && ((kind, session) => setDialog({ kind, session }))}
				onAdd={canChange && (() => setDialog({ kind: "add" }))}
			/>
			<SessionDialogs
				dialog={dialog}
				event={event}
				onClone={onClone}
				onClose={() => setDialog(null)}
				onDelete={onDelete}
				onSave={onSave}
			/>
		</>
	)
}
