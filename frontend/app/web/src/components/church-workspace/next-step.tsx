import { ChevronRight } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { ComputedText, Localized } from "@/localization"

export type NextStepKey =
	| "series.create"
	| "churchWorkspace.editLocation"
	| "churchWorkspace.editCampuses"
	| "churchWorkspace.manageTeams"
	| "churchWorkspace.eventDialogTitle"
	| "churchWorkspace.nextCampus"
	| "churchWorkspace.nextEvent"
	| "churchWorkspace.nextLocation"
	| "churchWorkspace.nextTeam"

type NextStepProps = {
	number?: number
	onSelect?: () => void
	text: NextStepKey
}

export const NextStep = ({ number, onSelect, text }: NextStepProps) => {
	const content = (
		<>
			{number !== undefined && (
				<Badge className="mt-0.5" variant="secondary">
					<ComputedText value={number} />
				</Badge>
			)}
			<p className="flex-1 text-sm leading-6">
				<Localized str={text} />
			</p>
		</>
	)

	if (onSelect === undefined) {
		return (
			<div className="flex items-start gap-3 rounded-xl border p-3 opacity-70">
				{content}
				<span className="sr-only">
					<Localized str="churchWorkspace.nextStepUnavailable" />
				</span>
			</div>
		)
	}

	return (
		<button
			className="group flex w-full items-start gap-3 rounded-xl border p-3 text-start transition-colors outline-none hover:border-primary/50 hover:bg-primary/5 focus-visible:ring-3 focus-visible:ring-ring/50"
			onClick={onSelect}
			type="button"
		>
			{content}
			<ChevronRight
				aria-hidden="true"
				className="mt-1 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary rtl:rotate-180"
			/>
		</button>
	)
}
