import { useState } from "react"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Localized } from "@/localization"
import type { DeleteSessionProps } from "./types"

export function DeleteSession({ session, onDelete }: DeleteSessionProps) {
	const [open, setOpen] = useState(false)
	const [deleting, setDeleting] = useState(false)
	const [failed, setFailed] = useState(false)

	const remove = async () => {
		setDeleting(true)
		setFailed(false)
		try {
			await onDelete(session.id)
			setOpen(false)
		} catch {
			setFailed(true)
		} finally {
			setDeleting(false)
		}
	}

	return (
		<>
			<Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
				<Trash2 data-icon="inline-start" />
				<Localized str="sessions.delete" />
			</Button>
			<Dialog open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							<Localized str="sessions.deleteTitle" values={{ session: session.name }} />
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
						<Button variant="outline" disabled={deleting} onClick={() => setOpen(false)}>
							<Localized str="planning.cancel" />
						</Button>
						<Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
							<Localized str="sessions.delete" />
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	)
}
