import { useState } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Localized } from "@/localization"
import type { DeleteConfirmationProps } from "./types"

/** An in-place "are you sure" that explains a refusal instead of failing silently. */
export const DeleteConfirmation = ({
	blockedMessage,
	name,
	onCancel,
	onConfirm,
}: DeleteConfirmationProps) => {
	const [isDeleting, setIsDeleting] = useState(false)
	const [isBlocked, setIsBlocked] = useState(false)

	const confirm = async () => {
		setIsDeleting(true)
		setIsBlocked(false)
		try {
			await onConfirm()
		} catch {
			setIsBlocked(true)
			setIsDeleting(false)
		}
	}

	return (
		<Alert variant="destructive">
			<AlertTitle>
				<Localized str="structure.deleteTitle" values={{ name }} />
			</AlertTitle>
			<AlertDescription className="flex flex-col gap-3">
				{isBlocked && <p role="alert">{blockedMessage}</p>}
				<div className="flex gap-2">
					<Button
						disabled={isDeleting}
						onClick={() => void confirm()}
						size="sm"
						variant="destructive"
					>
						<Localized str="structure.confirm" />
					</Button>
					<Button disabled={isDeleting} onClick={onCancel} size="sm" variant="outline">
						<Localized str="structure.cancel" />
					</Button>
				</div>
			</AlertDescription>
		</Alert>
	)
}
