import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@/components/ui/empty"
import { Button } from "@/components/ui/button"
import { ComputedText, Localized } from "@/localization"

const COMMON_MINISTRIES = ["Worship", "Kids", "Youth", "Hospitality", "Outreach"] as const

/** First-run help: one click creates a common ministry, and nothing is automatic. */
export const QuickStart = ({ onCreate }: { onCreate: (name: string) => Promise<void> }) => (
	<Empty className="border">
		<EmptyHeader>
			<EmptyTitle>
				<Localized str="structure.ministries.empty" />
			</EmptyTitle>
			<EmptyDescription>
				<Localized str="structure.ministries.emptyDescription" />
			</EmptyDescription>
		</EmptyHeader>
		<EmptyContent>
			<p className="text-sm font-medium">
				<Localized str="structure.ministries.quickStart" />
			</p>
			<div className="flex flex-wrap justify-center gap-2">
				{COMMON_MINISTRIES.map((name) => (
					<Button key={name} onClick={() => void onCreate(name)} variant="outline">
						<ComputedText value={name} />
					</Button>
				))}
			</div>
		</EmptyContent>
	</Empty>
)
