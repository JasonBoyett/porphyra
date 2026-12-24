import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Localized, useTranslation } from "@/localization"
import { sessionTime } from "./session-times"
import type { DeleteSessionProps } from "./types"

export function DeleteSession({ event, session, onDelete, onClose }: DeleteSessionProps) {
	const { activeLocale } = useTranslation()
	const [deleting, setDeleting] = useState(false)
	const [failed, setFailed] = useState(false)

	const remove = async () => {
		setDeleting(true)
		setFailed(false)
		try {
			await onDelete(session.id)
			onClose()
		} catch {
			setFailed(true)
			setDeleting(false)
		}
	}

	return (
		<Dialog open onOpenChange={(open) => !open && !deleting && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						<Localized
							str="sessions.deleteTitle"
							values={{
								session: `${session.name}, ${sessionTime(session, event, activeLocale)}`,
							}}
						/>
					</DialogTitle>
					<DialogDescription>
						<Localized str="sessions.deleteHelp" />
					</DialogDescription>
				</DialogHeader>
				{failed && (
					<p role="alert">
						<Localized str="sessions.changeError" />
					</p>
				)}
				<DialogFooter>
					<Button variant="outline" disabled={deleting} onClick={onClose}>
						<Localized str="planning.cancel" />
					</Button>
					<Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
						<Localized str="sessions.delete" />
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
