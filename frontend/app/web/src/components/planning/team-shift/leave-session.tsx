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
import type { LeaveSessionProps } from "./types"

/** Asks before a crew with people on it leaves a session. */
export const LeaveSession = ({ crew, session, people, onClose, onLeave }: LeaveSessionProps) => (
	<Dialog open onOpenChange={(open) => !open && onClose()}>
		<DialogContent>
			<DialogHeader>
				<DialogTitle className="pe-6">
					<Localized str="crews.leaveTitle" values={{ crew, session }} />
				</DialogTitle>
				<DialogDescription>
					<Localized pluralize str="crews.leaveHelp" values={{ count: people }} />
				</DialogDescription>
			</DialogHeader>
			<DialogFooter>
				<Button onClick={onClose} variant="outline">
					<Localized str="planning.cancel" />
				</Button>
				<Button onClick={onLeave} variant="destructive">
					<Localized str="crews.leave" />
				</Button>
			</DialogFooter>
		</DialogContent>
	</Dialog>
)
