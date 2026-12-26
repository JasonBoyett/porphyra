import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Localized } from "@/localization"
import type { InlineRenameProps } from "./types"

/** Rename a record where it is shown; closes itself when the save succeeds. */
export const InlineRename = ({ id, name, onCancel, onSave }: InlineRenameProps) => {
	const [isSaving, setIsSaving] = useState(false)
	const [hasError, setHasError] = useState(false)

	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const next = String(new FormData(event.currentTarget).get("name")).trim()
		if (next === "" || next === name) {
			onCancel()
			return
		}
		setIsSaving(true)
		setHasError(false)
		try {
			await onSave(next)
			onCancel()
		} catch {
			setHasError(true)
			setIsSaving(false)
		}
	}

	return (
		<form onSubmit={submit}>
			<Field data-invalid={hasError}>
				<div className="flex gap-2">
					<Input
						aria-invalid={hasError}
						aria-label={name}
						autoFocus
						defaultValue={name}
						disabled={isSaving}
						id={id}
						maxLength={200}
						name="name"
						onChange={() => setHasError(false)}
						required
					/>
					<Button disabled={isSaving} size="sm" type="submit">
						<Localized str={isSaving ? "structure.saving" : "structure.save"} />
					</Button>
					<Button disabled={isSaving} onClick={onCancel} size="sm" type="button" variant="outline">
						<Localized str="structure.cancel" />
					</Button>
				</div>
				{hasError && (
					<FieldError>
						<Localized str="structure.nameTaken" />
					</FieldError>
				)}
			</Field>
		</form>
	)
}
