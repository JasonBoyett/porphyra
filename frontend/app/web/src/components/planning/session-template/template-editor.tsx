import { useState, type FormEvent } from "react"
import type { TemplateSlot } from "@porphyra/frontend/api/types"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Localized } from "@/localization"
import type { TemplateEditorProps } from "./types"

export function TemplateEditor({ series, template, onSave, onClose }: TemplateEditorProps) {
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)
	const [rows, setRows] = useState<TemplateSlot[]>(
		() =>
			template?.sessions ?? [
				{
					name: series.title,
					localStart: series.startsAt,
					durationMinutes: series.durationMinutes,
					isPublic: false,
					dayOffset: 0,
				},
			],
	)
	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const data = new FormData(event.currentTarget)
		setSaving(true)
		setFailed(false)
		try {
			await onSave({
				id: template?.id,
				expectedRevision: template?.revision,
				name: String(data.get("name")).trim(),
				sessions: rows.map((row, i) => ({
					id: template ? row.id : undefined,
					name: String(data.get("name-" + i)).trim(),
					localStart: String(data.get("time-" + i)),
					durationMinutes: Number(data.get("minutes-" + i)) || null,
					dayOffset: Number(data.get("day-" + i)),
					isPublic: data.has("public-" + i),
				})),
			})
			onClose()
		} catch {
			setFailed(true)
			setSaving(false)
		}
	}
	return (
		<Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
				<form onSubmit={submit} className="flex flex-col gap-5">
					<DialogHeader>
						<DialogTitle>
							<Localized str={template ? "templates.edit" : "templates.new"} />
						</DialogTitle>
						<DialogDescription>
							<Localized str={template ? "templates.editHelp" : "templates.createHelp"} />
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor="template-name">
							<Localized str="templates.name" />
						</FieldLabel>
						<Input
							id="template-name"
							name="name"
							defaultValue={template?.name ?? series.title}
							required
							maxLength={200}
						/>
					</Field>
					{rows.map((row, i) => (
						<FieldGroup key={row.id ?? i} className="gap-3 rounded-lg border p-4">
							<Field>
								<FieldLabel htmlFor={"slot-" + i}>
									<Localized str={i === 0 ? "templates.primary" : "sessions.name"} />
								</FieldLabel>
								<Input
									id={"slot-" + i}
									name={"name-" + i}
									defaultValue={row.name}
									maxLength={200}
									required
								/>
							</Field>
							<div className="grid gap-3 sm:grid-cols-3">
								<Field>
									<FieldLabel htmlFor={"offset-" + i}>
										<Localized str="sessions.day" />
									</FieldLabel>
									<Input
										id={"offset-" + i}
										name={"day-" + i}
										type="number"
										min={-366}
										max={366}
										required
										readOnly={i === 0}
										defaultValue={row.dayOffset}
									/>
								</Field>
								<Field>
									<FieldLabel htmlFor={"clock-" + i}>
										<Localized str="planning.startsAt" />
									</FieldLabel>
									<Input
										id={"clock-" + i}
										name={"time-" + i}
										type="time"
										required
										step={1}
										defaultValue={row.localStart}
									/>
								</Field>
								<Field>
									<FieldLabel htmlFor={"duration-" + i}>
										<Localized str="sessions.duration" />
									</FieldLabel>
									<Input
										id={"duration-" + i}
										name={"minutes-" + i}
										type="number"
										min={1}
										max={1440}
										defaultValue={row.durationMinutes ?? ""}
									/>
								</Field>
							</div>
							<Field orientation="horizontal">
								<Checkbox id={"public-" + i} name={"public-" + i} defaultChecked={row.isPublic} />
								<FieldLabel htmlFor={"public-" + i}>
									<Localized str="sessions.public" />
								</FieldLabel>
							</Field>
							{!template && i > 0 && (
								<Button
									type="button"
									size="sm"
									variant="ghost"
									onClick={() => setRows(rows.filter((item) => item !== row))}
								>
									<Localized str="templates.remove" />
								</Button>
							)}
						</FieldGroup>
					))}
					{!template && (
						<Button
							type="button"
							variant="outline"
							disabled={rows.length >= 100}
							onClick={() =>
								setRows([
									...rows,
									{
										id: crypto.randomUUID(),
										name: "",
										dayOffset: 0,
										localStart: "10:00",
										isPublic: false,
									},
								])
							}
						>
							<Localized str="sessions.add" />
						</Button>
					)}
					{failed && (
						<p role="alert">
							<Localized str="templates.error" />
						</p>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onClose} disabled={saving}>
							<Localized str="planning.cancel" />
						</Button>
						<Button type="submit" disabled={saving}>
							<Localized str="planning.save" />
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
