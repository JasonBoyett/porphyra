import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Localized } from "@/localization"
import type { RenameCrewProps } from "./types"

export function RenameCrew({ crew, onRename, onClose }: RenameCrewProps) {
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)

	const submit = async (submitted: FormEvent<HTMLFormElement>) => {
		submitted.preventDefault()
		const name = String(new FormData(submitted.currentTarget).get("name")).trim()
		setSaving(true)
		setFailed(false)
		try {
			await onRename(name)
			onClose()
		} catch {
			setFailed(true)
			setSaving(false)
		}
	}

	return (
		<Dialog onOpenChange={(open) => !open && !saving && onClose()} open>
			<DialogContent>
				<form className="flex flex-col gap-5" onSubmit={submit}>
					<DialogHeader>
						<DialogTitle>
							<Localized str="blocks.rename" values={{ block: crew.name }} />
						</DialogTitle>
						<DialogDescription>
							<Localized str="blocks.renameHelp" />
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor="crew-name">
							<Localized str="blocks.name" />
						</FieldLabel>
						<Input
							defaultValue={crew.name}
							id="crew-name"
							maxLength={200}
							name="name"
							pattern=".*\S.*"
							required
						/>
					</Field>
					{failed && (
						<p className="text-sm text-destructive" role="alert">
							<Localized str="blocks.error" />
						</p>
					)}
					<DialogFooter>
						<Button disabled={saving} onClick={onClose} type="button" variant="outline">
							<Localized str="planning.cancel" />
						</Button>
						<Button disabled={saving} type="submit">
							<Localized str="planning.save" />
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
