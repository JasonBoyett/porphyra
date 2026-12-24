import { useState } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ComputedText, Localized, useSimpleLocalizedString } from "@/localization"
import { pendingState } from "./pending"
import type { SessionNoticeProps } from "./types"

const help = {
	lapsed: "sessions.lapsedHelp",
	soon: "sessions.pendingSoon",
	pending: "sessions.pendingHelp",
} as const

/** Explains a session that is not confirmed yet, and offers to confirm it. */
export function PendingNotice({ session, onConfirm }: SessionNoticeProps) {
	const [now] = useState(() => Date.now())
	const [isConfirming, setIsConfirming] = useState(false)
	const changeError = useSimpleLocalizedString("sessions.changeError")
	const state = pendingState(session, now)
	if (!state) return null

	const confirm = async () => {
		setIsConfirming(true)
		try {
			await onConfirm?.(session.id)
		} catch {
			toast.error(changeError)
		} finally {
			setIsConfirming(false)
		}
	}

	return (
		<Alert>
			<AlertTitle>
				<ComputedText value={session.name} />
			</AlertTitle>
			<AlertDescription className="flex flex-col items-start gap-3">
				<p>
					<Localized str={help[state]} />
				</p>
				{onConfirm && state !== "lapsed" && (
					<Button disabled={isConfirming} onClick={() => void confirm()} size="sm">
						<Localized str="sessions.confirm" />
					</Button>
				)}
			</AlertDescription>
		</Alert>
	)
}
