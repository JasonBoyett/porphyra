import { useState } from "react"

import { LocalizationScope } from "@/localization"
import { EventHeader } from "../event-header"
import { SessionDialogs } from "../event-sessions/session-dialogs"
import { SessionList } from "../event-sessions/session-list"
import type { OpenSessionDialog } from "../event-sessions/types"
import { SessionStaffing } from "./session-staffing"
import type { EventOverviewProps } from "./types"

/** An event with several sessions: when they are, and which still need people. */
export function EventOverview({ event, sessions, onOpenSession, ...header }: EventOverviewProps) {
	const [dialog, setDialog] = useState<OpenSessionDialog | null>(null)
	const canChange = sessions.onSave && sessions.onClone && sessions.onDelete

	return (
		<LocalizationScope name="planning.sessions">
			<main className="mx-auto max-w-310 px-6 pt-14 pb-16 max-md:px-4 max-md:pt-10">
				<EventHeader {...header} event={event} onAcknowledgeDoors={sessions.onAcknowledgeDoors} />
				<SessionList
					details={(session) => <SessionStaffing event={event} session={session} />}
					event={event}
					menu={canChange && ((kind, session) => setDialog({ kind, session }))}
					onAdd={canChange && (() => setDialog({ kind: "add" }))}
					onOpen={onOpenSession}
				/>
				<SessionDialogs
					dialog={dialog}
					event={event}
					onClone={sessions.onClone}
					onClose={() => setDialog(null)}
					onDelete={sessions.onDelete}
					onSave={sessions.onSave}
				/>
			</main>
		</LocalizationScope>
	)
}
