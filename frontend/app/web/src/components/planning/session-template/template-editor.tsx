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
import { Checkbox } from "@/components/ui/checkbox"
import { Localized } from "@/localization"
import { openingSession } from "../event-sessions/layout"
import type { TeamDraft } from "../series-editor/types"
import { useCrewLabel } from "../team-shift/use-crew-label"
import { changeTeams } from "./crew-setup"
import { RemovalReview } from "./removal-review"
import { SlotCrews } from "./slot-crews"
import { SlotFields } from "./slot-fields"
import {
	asPlan,
	isComplete,
	serializeTemplate,
	tidy,
	toTemplateDraft,
	type SlotDraft,
	type TemplateDraft,
} from "./template-drafts"
import { TemplateSessions } from "./template-sessions"
import type { TemplateEditorProps } from "./types"

const openingKey = (draft: TemplateDraft) => openingSession(asPlan(draft))?.id

export function TemplateEditor({
	series,
	church,
	template,
	usage,
	teamTemplates,
	onSave,
	onClose,
}: TemplateEditorProps) {
	const crewLabel = useCrewLabel()
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)
	const [draft, setDraft] = useState<TemplateDraft>(() =>
		toTemplateDraft(template, {
			name: series.title,
			localStart: series.startsAt,
			durationMinutes: series.durationMinutes,
			isPublic: false,
			dayOffset: 0,
		}),
	)
	const [selectedKey, setSelectedKey] = useState(() => openingKey(draft))
	const [incomplete, setIncomplete] = useState(false)
	const selected = draft.slots.find((slot) => slot.key === selectedKey) ?? draft.slots[0]
	const removed = (template?.sessions ?? []).filter(
		(slot) => !draft.slots.some((item) => item.id === slot.id),
	)
	const names = Object.fromEntries(removed.map((slot) => [slot.id ?? "", slot.name]))
	const removedUsage = usage?.filter((item) => item.templateSessionId in names)
	const startsOnEventDay = draft.slots.some((slot) => slot.dayOffset === 0)
	// Removing without knowing which dates are affected would skip the review.
	const awaitingUsage = removed.length > 0 && !removedUsage

	const teamLabel = (team: TeamDraft, teamName: string) => {
		const crew = draft.crews.find((item) => item.id === team.shiftId)
		return crew ? crewLabel(crew.name, teamName) : teamName
	}
	const changeSelected = (changes: Partial<SlotDraft>) => {
		setIncomplete(false)
		setDraft((current) => ({
			...current,
			slots: current.slots.map((slot) =>
				slot.key === selected.key ? { ...slot, ...changes } : slot,
			),
		}))
	}
	const remove = (key: string) => {
		const remaining = tidy({ ...draft, slots: draft.slots.filter((slot) => slot.key !== key) })
		setDraft(remaining)
		if (key === selected.key) setSelectedKey(openingKey(remaining))
	}

	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const data = new FormData(event.currentTarget)
		const unfinished = draft.slots.find((slot) => !isComplete(slot))
		if (unfinished) {
			// Its fields may not be on screen, so the browser cannot point at them.
			setSelectedKey(unfinished.key)
			setIncomplete(true)
			return
		}
		setSaving(true)
		setFailed(false)
		try {
			await onSave({
				...serializeTemplate(draft, template),
				name: String(data.get("name")).trim(),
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
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl">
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
					<p className="text-sm text-muted-foreground">
						<Localized str="templates.mainTeams" />
					</p>
					<TemplateSessions
						draft={draft}
						onChange={setDraft}
						onRemove={remove}
						onSelect={setSelectedKey}
						selectedKey={selected.key}
					/>
					<SlotFields
						church={church}
						crews={(team, teamName) => (
							<SlotCrews
								draft={draft}
								onChange={setDraft}
								slotKey={selected.key}
								team={team}
								teamName={teamName}
							/>
						)}
						key={selected.key}
						teamLabel={teamLabel}
						onChange={changeSelected}
						onTeamsChange={(teams) =>
							setDraft((current) => changeTeams(current, selected.key, teams))
						}
						onRemove={draft.slots.length > 1 ? () => remove(selected.key) : undefined}
						slot={selected}
						teamTemplates={teamTemplates}
					/>
					{incomplete && (
						<p className="text-sm text-destructive" role="alert">
							<Localized str="templates.incomplete" />
						</p>
					)}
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
					{!startsOnEventDay && (
						<p className="text-sm text-destructive" role="alert">
							<Localized str="templates.needsDay" />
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
						<Button type="submit" disabled={saving || awaitingUsage || !startsOnEventDay}>
							<Localized str="planning.save" />
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
