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
import { Localized, useSimpleLocalizedString, useTranslation } from "@/localization"
import { partOfDay, suggestedCloneTime } from "./layout"
import { sessionTime } from "./session-times"
import type { CloneSessionProps } from "./types"

export function CloneSession({ event, session, onClone, onClose }: CloneSessionProps) {
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)
	const { activeLocale } = useTranslation()
	const newBlockName = useSimpleLocalizedString(`blocks.${partOfDay(session.localStart)}`)

	const submit = async (submitted: FormEvent<HTMLFormElement>) => {
		submitted.preventDefault()
		const data = new FormData(submitted.currentTarget)
		setSaving(true)
		setFailed(false)
		try {
			await onClone({
				session_id: session.id,
				localStart: String(data.get("localStart")),
				blockName: newBlockName,
			})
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
							<Localized
								str="sessions.cloneTitle"
								values={{
									session: `${session.name}, ${sessionTime(session, event, activeLocale)}`,
								}}
							/>
						</DialogTitle>
						<DialogDescription>
							<Localized str="sessions.cloneHelp" />
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor="clone-time">
							<Localized str="planning.startsAt" />
						</FieldLabel>
						<Input
							defaultValue={suggestedCloneTime(event, session)}
							id="clone-time"
							name="localStart"
							required
							type="time"
						/>
					</Field>
					{failed && (
						<p className="text-sm text-destructive" role="alert">
							<Localized str="sessions.changeError" />
						</p>
					)}
					<DialogFooter>
						<Button disabled={saving} onClick={onClose} type="button" variant="outline">
							<Localized str="planning.cancel" />
						</Button>
						<Button disabled={saving} type="submit">
							<Localized str="sessions.clone" />
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
