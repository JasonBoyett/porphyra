import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { Localized } from "@/localization"
import { AddNameForm } from "./add-name-form"
import { MinistryTeams } from "./ministry-teams"
import type { ChurchWorkspaceMinistry } from "./types"

type MinistriesDialogProps = {
	ministries: ChurchWorkspaceMinistry[]
	onClose: () => void
	onCreateMinistry: (name: string) => Promise<void>
	onCreateTeam: (ministryId: string, name: string) => Promise<void>
}

/**
 * Ministries are read from the live dashboard query, so records added here
 * appear once the sync client refreshes it.
 */
export const MinistriesDialog = ({
	ministries,
	onClose,
	onCreateMinistry,
	onCreateTeam,
}: MinistriesDialogProps) => (
	<Dialog open onOpenChange={(open) => !open && onClose()}>
		<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
			<DialogHeader>
				<DialogTitle>
					<Localized str="churchWorkspace.ministriesDialogTitle" />
				</DialogTitle>
				<DialogDescription>
					<Localized str="churchWorkspace.ministriesDialogDescription" />
				</DialogDescription>
			</DialogHeader>

			{ministries.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					<Localized str="churchWorkspace.noMinistries" />
				</p>
			) : (
				<div className="flex flex-col gap-3">
					{ministries.map((ministry) => (
						<MinistryTeams
							key={ministry.id}
							ministry={ministry}
							onCreateTeam={(name) => onCreateTeam(ministry.id, name)}
						/>
					))}
				</div>
			)}

			<Separator />

			<AddNameForm
				errorMessage={<Localized str="churchWorkspace.unableToCreateMinistry" />}
				id="workspace-new-ministry"
				label={<Localized str="churchWorkspace.newMinistryName" />}
				onSubmit={onCreateMinistry}
				submitLabel={<Localized str="churchWorkspace.addMinistry" />}
			/>

			<DialogFooter>
				<Button onClick={onClose} type="button" variant="outline">
					<Localized str="common.close" />
				</Button>
			</DialogFooter>
		</DialogContent>
	</Dialog>
)
