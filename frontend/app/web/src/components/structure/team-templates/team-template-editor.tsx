import { useState, type FormEvent } from "react"

import { rolesToDrafts, serializeRoles } from "@/components/planning/series-editor/team-drafts"
import { TeamSetupFields } from "@/components/planning/series-editor/team-setup-fields"
import type { TeamSetup } from "@/components/planning/series-editor/types"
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
import type { TeamTemplateEditorProps } from "./types"

export function TeamTemplateEditor({ template, onSave, onClose }: TeamTemplateEditorProps) {
	const [setup, setSetup] = useState<TeamSetup>(() => ({
		roles: rolesToDrafts(template?.roles ?? {}),
		notes: template?.notes,
		callTimeOffsetMinutes: template?.callTimeOffsetMinutes,
	}))
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)

	const submit = async (submitted: FormEvent<HTMLFormElement>) => {
		submitted.preventDefault()
		const name = String(new FormData(submitted.currentTarget).get("name")).trim()
		setSaving(true)
		setFailed(false)
		try {
			await onSave({
				id: template?.id,
				expectedRevision: template?.revision,
				name,
				roles: serializeRoles(setup.roles),
				notes: setup.notes,
				callTimeOffsetMinutes: setup.callTimeOffsetMinutes,
			})
			onClose()
		} catch {
			setFailed(true)
			setSaving(false)
		}
	}

	return (
		<Dialog onOpenChange={(open) => !open && !saving && onClose()} open>
			<DialogContent className="max-h-[90dvh] overflow-y-auto">
				<form className="flex flex-col gap-5" onSubmit={submit}>
					<DialogHeader>
						<DialogTitle>
							{template ? (
								<Localized str="teamTemplates.edit" values={{ template: template.name }} />
							) : (
								<Localized str="teamTemplates.new" />
							)}
						</DialogTitle>
						<DialogDescription>
							<Localized str="teamTemplates.help" />
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor="team-template-name">
							<Localized str="teamTemplates.name" />
						</FieldLabel>
						<Input
							defaultValue={template?.name}
							id="team-template-name"
							maxLength={200}
							name="name"
							pattern=".*\S.*"
							required
						/>
					</Field>
					<TeamSetupFields
						idPrefix="team-template"
						onChange={(changes) => setSetup((current) => ({ ...current, ...changes }))}
						setup={setup}
					/>
					{failed && (
						<p className="text-sm text-destructive" role="alert">
							<Localized str="teamTemplates.error" />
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
