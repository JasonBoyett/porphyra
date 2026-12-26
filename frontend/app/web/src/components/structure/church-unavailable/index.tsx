import { AlertCircle } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Localized, LocalizationScope } from "@/localization"

/** Shown when the church cannot be found or the viewer has no access to it. */
export const ChurchUnavailable = () => (
	<LocalizationScope name="structure-unavailable">
		<main className="mx-auto flex max-w-310 flex-col gap-8 px-6 py-12">
			<Alert variant="destructive">
				<AlertCircle />
				<AlertTitle>
					<Localized str="churchWorkspace.unavailableTitle" />
				</AlertTitle>
				<AlertDescription>
					<Localized str="churchWorkspace.unavailableDescription" />
				</AlertDescription>
			</Alert>
		</main>
	</LocalizationScope>
)
