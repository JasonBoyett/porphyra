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
import { TeamFields } from "../series-editor/team-fields"
import { ShiftEditor } from "../shift-editor"
import type { ShiftDraft } from "../shift-editor/types"
import { serializeTeam, toDrafts } from "../series-editor/team-drafts"
import type { TeamDraft } from "../series-editor/types"
import { RemovalReview } from "./removal-review"
import type { TemplateEditorProps } from "./types"

type Row = Omit<TemplateSlot, "teams"> & { key: string; teams: TeamDraft[] }

export function TemplateEditor({
	series,
	church,
	template,
	usage,
	onSave,
	onClose,
}: TemplateEditorProps) {
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)
	const [rows, setRows] = useState<Row[]>(() =>
		(
			template?.sessions ?? [
				{
					name: series.title,
					localStart: series.startsAt,
					durationMinutes: series.durationMinutes,
					isPublic: false,
					dayOffset: 0,
				},
			]
		).map((slot: TemplateSlot) => ({
			...slot,
			key: slot.id ?? "main",
			teams: toDrafts(slot.teams ?? []),
		})),
	)
	const removed = (template?.sessions ?? []).filter(
		(slot) => !rows.some((row) => row.id === slot.id),
	)
	const names = Object.fromEntries(removed.map((slot) => [slot.id ?? "", slot.name]))
	const removedUsage = usage?.filter((item) => item.templateSessionId in names)
	const [shifts, setShifts] = useState<ShiftDraft[]>(() =>
		(template?.shifts ?? []).map((shift, index) => ({
			key: shift.id ?? String(index),
			id: shift.id,
			name: shift.name,
			// Rows of a saved template are keyed by their session id.
			sessionKeys: shift.sessionIndexes.map((i) => template?.sessions[i]?.id ?? "main"),
			teamIds: shift.teamIds ?? [],
		})),
	)
	const keptShifts = shifts.map((shift) => ({
		...shift,
		sessionKeys: shift.sessionKeys.filter((key) => rows.some((row) => row.key === key)),
	}))
	const emptyShift = keptShifts.some((shift) => shift.sessionKeys.length === 0)
	// Removing without knowing which dates are affected would skip the review.
	const awaitingUsage = removed.length > 0 && !removedUsage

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
				sessions: rows.map((row) => ({
					id: row.id,
					name: String(data.get("name-" + row.key)).trim(),
					localStart: String(data.get("time-" + row.key)),
					durationMinutes: Number(data.get("minutes-" + row.key)) || null,
					dayOffset: Number(data.get("day-" + row.key)),
					isPublic: data.has("public-" + row.key),
					teams: row.teams.map(serializeTeam),
				})),
				shifts: keptShifts.map((shift) => ({
					id: shift.id,
					name: shift.name.trim(),
					sessionIndexes: rows.flatMap((row, index) =>
						shift.sessionKeys.includes(row.key) ? [index] : [],
					),
					teamIds: shift.teamIds,
				})),
				updateUpcoming: data.has("update-upcoming"),
				removeSessionIds: data.getAll("remove").map(String),
				cancelScheduledSessionIds: data.getAll("cancel-scheduled").map(String),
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
						<FieldGroup key={row.key} className="gap-3 rounded-lg border p-4">
							<Field>
								<FieldLabel htmlFor={"slot-" + row.key}>
									<Localized str={i === 0 ? "templates.primary" : "sessions.name"} />
								</FieldLabel>
								<Input
									id={"slot-" + row.key}
									name={"name-" + row.key}
									defaultValue={row.name}
									onChange={(event) =>
										setRows((current) =>
											current.map((item) =>
												item.key === row.key ? { ...item, name: event.target.value } : item,
											),
										)
									}
									maxLength={200}
									required
								/>
							</Field>
							<div className="grid gap-3 sm:grid-cols-3">
								<Field>
									<FieldLabel htmlFor={"offset-" + row.key}>
										<Localized str="sessions.day" />
									</FieldLabel>
									<Input
										id={"offset-" + row.key}
										name={"day-" + row.key}
										type="number"
										min={-366}
										max={366}
										required
										readOnly={i === 0}
										defaultValue={row.dayOffset}
									/>
								</Field>
								<Field>
									<FieldLabel htmlFor={"clock-" + row.key}>
										<Localized str="planning.startsAt" />
									</FieldLabel>
									<Input
										id={"clock-" + row.key}
										name={"time-" + row.key}
										type="time"
										required
										step={1}
										defaultValue={row.localStart}
									/>
								</Field>
								<Field>
									<FieldLabel htmlFor={"duration-" + row.key}>
										<Localized str="sessions.duration" />
									</FieldLabel>
									<Input
										id={"duration-" + row.key}
										name={"minutes-" + row.key}
										type="number"
										min={1}
										max={1440}
										defaultValue={row.durationMinutes ?? ""}
									/>
								</Field>
							</div>
							<Field orientation="horizontal">
								<Checkbox
									id={"public-" + row.key}
									name={"public-" + row.key}
									defaultChecked={row.isPublic}
								/>
								<FieldLabel htmlFor={"public-" + row.key}>
									<Localized str="sessions.public" />
								</FieldLabel>
							</Field>
							<details open={row.teams.length > 0}>
								<summary className="cursor-pointer text-sm font-medium">
									<Localized str="templates.teams" values={{ count: row.teams.length }} />
								</summary>
								<div className="pt-3">
									{i === 0 && (
										<p className="pb-3 text-sm text-muted-foreground">
											<Localized str="templates.mainTeams" />
										</p>
									)}
									<TeamFields
										church={church}
										teams={row.teams}
										idPrefix={row.key + "-"}
										onChange={(teams) =>
											setRows((current) =>
												current.map((item) => (item.key === row.key ? { ...item, teams } : item)),
											)
										}
									/>
								</div>
							</details>
							{i > 0 && (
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
					<Button
						type="button"
						variant="outline"
						disabled={rows.length >= 100}
						onClick={() =>
							setRows([
								...rows,
								{
									key: crypto.randomUUID(),
									name: "",
									dayOffset: 0,
									localStart: "10:00",
									isPublic: false,
									teams: [],
								},
							])
						}
					>
						<Localized str="sessions.add" />
					</Button>
					<details open={shifts.length > 0}>
						<summary className="cursor-pointer text-sm font-medium">
							<Localized str="shifts.title" />
						</summary>
						<div className="pt-3">
							<ShiftEditor
								onChange={setShifts}
								sessions={rows.map((row) => ({ key: row.key, name: row.name }))}
								shifts={keptShifts}
								teams={church.ministries.flatMap((ministry) => ministry.teams)}
							/>
						</div>
					</details>
					{template && (
						<Field orientation="horizontal">
							<Checkbox id="update-upcoming" name="update-upcoming" />
							<FieldLabel htmlFor="update-upcoming">
								<Localized str="templates.updateUpcoming" />
							</FieldLabel>
						</Field>
					)}
					{removedUsage && <RemovalReview usage={removedUsage} names={names} />}
					{awaitingUsage && (
						<p role="status">
							<Localized str="templates.usageLoading" />
						</p>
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
						<Button type="submit" disabled={saving || awaitingUsage || emptyShift}>
							<Localized str="planning.save" />
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
