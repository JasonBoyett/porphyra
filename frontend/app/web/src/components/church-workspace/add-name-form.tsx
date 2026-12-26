import { useState, type FormEvent, type ReactNode } from "react"
import { PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

type AddNameFormProps = {
	errorMessage: ReactNode
	id: string
	label: ReactNode
	onSubmit: (name: string) => Promise<void>
	submitLabel: ReactNode
}

/** A single-field form that adds a named record and clears itself on success. */
export const AddNameForm = ({
	errorMessage,
	id,
	label,
	onSubmit,
	submitLabel,
}: AddNameFormProps) => {
	const [isSaving, setIsSaving] = useState(false)
	const [hasError, setHasError] = useState(false)

	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const form = event.currentTarget
		const name = String(new FormData(form).get("name")).trim()
		if (name === "") return

		setIsSaving(true)
		setHasError(false)
		try {
			await onSubmit(name)
			form.reset()
		} catch {
			setHasError(true)
		} finally {
			setIsSaving(false)
		}
	}

	return (
		<form onSubmit={submit}>
			<Field data-invalid={hasError}>
				<FieldLabel htmlFor={id}>{label}</FieldLabel>
				<div className="flex gap-2">
					<Input
						aria-invalid={hasError}
						disabled={isSaving}
						id={id}
						maxLength={200}
						name="name"
						onChange={() => setHasError(false)}
						required
					/>
					<Button disabled={isSaving} type="submit" variant="secondary">
						<PlusIcon data-icon="inline-start" />
						{submitLabel}
					</Button>
				</div>
				{hasError && <FieldError>{errorMessage}</FieldError>}
			</Field>
		</form>
	)
}
