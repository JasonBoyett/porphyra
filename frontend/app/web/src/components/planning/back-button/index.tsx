import { ArrowLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ComputedText, Localized } from "@/localization"
import type { BackButtonProps } from "./types"

/** Goes up one screen, naming where that is. */
export const BackButton = ({ label, onClick }: BackButtonProps) => (
	<Button className="-ms-3" onClick={onClick} variant="ghost">
		<ArrowLeft aria-hidden="true" className="rtl:rotate-180" data-icon="inline-start" />
		<span className="sr-only">
			<Localized str="planning.backTo" />
		</span>
		<ComputedText value={label} />
	</Button>
)
