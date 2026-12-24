import { useState, type FormEvent } from "react"
import type { Recurrence } from "@porphyra/frontend/api/types"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { dateTimeLocalValue } from "@/lib/date-time"
import { ComputedText, Localized, useSimpleLocalizedString } from "@/localization"
import { RepeatFields } from "./repeat-fields"
import { TeamFields } from "./team-fields"
import { serializeTeam, toDrafts } from "./team-drafts"
import { SeriesImpactReview } from "../series-impact-review"
import type { AffectedEvent, SeriesAudience, SeriesEditorProps, TeamDraft } from "./types"

export function SeriesEditor({
	church,
	campuses,
	series,
	occurrence,
	edit,
	churchWide,
	teamTemplates,
	onSave,
	onClose,
}: SeriesEditorProps) {
	const [audience, setAudience] = useState<SeriesAudience>(() => {
		if (series) {
			if (series.churchSeriesId) return "every"
			return series.isChurchWide ? "shared" : "campus"
		}
		return churchWide ? "every" : "campus"
	})
	const churchSeries = churchWide?.series.find((item) => item.id === series?.churchSeriesId)
	// Only people who manage the whole church may change what every campus follows.
	const locked = !occurrence && !!series?.churchSeriesId && !churchSeries
	const everyCampusLabel = useSimpleLocalizedString("series.audienceEvery")
	const sharedLabel = useSimpleLocalizedString("series.audienceShared")
	const campusLabel = useSimpleLocalizedString("series.audienceCampus")
	const [campusId, setCampusId] = useState(series?.campusId ?? campuses[0].id)
	const zone =
		campuses.find((c) => c.id === campusId)?.location.timeZone ?? campuses[0].location.timeZone
	const origin = dateTimeLocalValue(occurrence?.origin, zone)
	const [date, setDate] = useState(
		() =>
			origin.slice(0, 10) ||
			series?.startDate ||
			dateTimeLocalValue(new Date().toISOString(), zone).slice(0, 10),
	)
	const [time, setTime] = useState(origin.slice(11) || series?.startsAt.slice(0, 5) || "10:00")
	const [rule, setRule] = useState<Recurrence>(
		series?.recurrence ?? { freq: "WEEKLY", interval: 1 },
	)
	// A single date starts with everything its first session would be saved with.
	const [teams, setTeams] = useState<TeamDraft[]>(() =>
		toDrafts((occurrence ? series?.openingTeams : undefined) ?? series?.teams ?? []),
	)
	const [active, setActive] = useState(series?.isActive ?? true)
	const [warningDays, setWarningDays] = useState(String(series?.reminderDays ?? 7))
	const severeMax = Math.max(0, Number(warningDays) - 1)
	const [pending, setPending] = useState(false)
	const [error, setError] = useState(false)
	const [confirmCancel, setConfirmCancel] = useState(false)
	const [affected, setAffected] = useState<AffectedEvent[] | null>(null)
	const [memberId, setMemberId] = useState("")
	const volunteers =
		occurrence?.volunteers.filter((v) => teams.some((t) => t.teamId === v.teamId)) ?? []
	const selected = volunteers.find((v) => v.teamMembershipId === memberId)
	const inviteTeam = teams.find((t) => t.teamId === selected?.teamId)
	const save = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const form = new FormData(event.currentTarget)
		const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value")
		setError(false)
		setPending(true)
		try {
			const details = {
				title: String(form.get("title")).trim(),
				description: String(form.get("description")),
				durationMinutes: Number(form.get("duration")) || null,
				teams: teams.map(serializeTeam),
			}
			if (occurrence && series) {
				const identity = { series_id: series.id, originalOccurrenceAt: occurrence.origin }
				const local = `${date}T${time}`
				await occurrence.onSave(
					action === "cancel"
						? { ...identity, status: "cancelled" }
						: {
								...identity,
								...details,
								startsAt: local === origin ? undefined : { local },
								status: selected ? "published" : "draft",
								invitation: selected
									? {
											teamMembershipId: selected.teamMembershipId,
											roleName: String(form.get("role") ?? "") || null,
											confirmConflict: false,
											confirmWarnings: false,
										}
									: undefined,
							},
				)
			} else {
				const fields = {
					...details,
					campusId,
					startDate: date,
					startsAt: series?.sessionTemplateId ? series.startsAt : time,
					recurrence: rule,
					isActive: active,
					reminderDays: Number(form.get("reminderDays")),
					visibilityDays: Number(form.get("visibilityDays")),
					severeDays: Number(form.get("severeDays")),
				}
				if (audience === "every" && churchWide) {
					const { campusId: _campus, ...shared } = fields
					await churchWide.onSave({
						...shared,
						id: churchSeries?.id,
						expectedRevision: churchSeries?.revision,
						sessionTemplateId: churchSeries?.sessionTemplateId,
					})
				} else if (series && edit) {
					const plans = await edit.onEdit({
						...fields,
						isChurchWide: series.isChurchWide,
						series_id: series.id,
						expectedRevision: series.revision,
					})
					if (plans.length > 0) {
						setAffected(plans)
						setPending(false)
						return
					}
				} else {
					await onSave({ ...fields, id: series?.id, isChurchWide: audience === "shared" })
				}
			}
			onClose()
		} catch {
			setError(true)
			setPending(false)
		}
	}
	if (affected && series && edit) {
		return (
			<SeriesImpactReview
				events={affected}
				onClose={onClose}
				onSync={edit.onSync}
				revision={series.revision + 1}
				seriesId={series.id}
			/>
		)
	}
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open && !pending) onClose()
			}}
		>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>
						<Localized
							str={occurrence ? "series.customize" : series ? "series.edit" : "series.create"}
						/>
					</DialogTitle>
					<DialogDescription>
						<Localized str={occurrence ? "series.oneDate" : "series.explain"} />
					</DialogDescription>
				</DialogHeader>
				<form onSubmit={save} className="flex flex-col gap-6">
					<FieldGroup>
						<Field>
							<FieldLabel htmlFor="series-title">
								<Localized str="planning.eventTitle" />
							</FieldLabel>
							<Input
								name="title"
								id="series-title"
								defaultValue={series?.title}
								required
								pattern=".*\S.*"
								maxLength={200}
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor="series-description">
								<Localized str="series.description" />
							</FieldLabel>
							<Input
								name="description"
								id="series-description"
								defaultValue={series?.description}
							/>
						</Field>
						{!occurrence && !series && churchWide && (
							<Field>
								<FieldLabel htmlFor="series-audience">
									<Localized str="series.audience" />
								</FieldLabel>
								<NativeSelect
									id="series-audience"
									value={audience}
									onChange={(e) => setAudience(e.target.value as SeriesAudience)}
								>
									<NativeSelectOption value="every" label={everyCampusLabel} />
									<NativeSelectOption value="shared" label={sharedLabel} />
									<NativeSelectOption value="campus" label={campusLabel} />
								</NativeSelect>
							</Field>
						)}
						{!occurrence && audience === "every" && (
							<FieldDescription>
								<Localized str={locked ? "series.everyLocked" : "series.everyHelp"} />
							</FieldDescription>
						)}
						<Field className={audience === "every" && !occurrence ? "hidden" : undefined}>
							<FieldLabel htmlFor="series-campus">
								<Localized str={audience === "shared" ? "series.host" : "planning.campus"} />
							</FieldLabel>
							<NativeSelect
								id="series-campus"
								disabled={!!series}
								value={campusId}
								onChange={(e) => setCampusId(e.target.value)}
							>
								{campuses.map((c) => (
									<NativeSelectOption key={c.id} value={c.id} label={c.name} />
								))}
							</NativeSelect>
							<small>
								<ComputedText value={zone} />
							</small>
						</Field>
						<FieldGroup className="sm:flex-row">
							<Field>
								<FieldLabel htmlFor="series-date">
									<Localized str="series.date" />
								</FieldLabel>
								<Input
									type="date"
									id="series-date"
									value={date}
									required
									min="1900-01-01"
									max="2200-12-31"
									onChange={(e) => setDate(e.target.value)}
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="series-time">
									<Localized str="churchOnboarding.startTime" />
								</FieldLabel>
								<Input
									type="time"
									id="series-time"
									readOnly={!!series?.sessionTemplateId && !occurrence}
									value={time}
									required
									onChange={(e) => setTime(e.target.value)}
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="series-duration">
									<Localized str="series.duration" />
								</FieldLabel>
								<Input
									id="series-duration"
									readOnly={!!series?.sessionTemplateId && !occurrence}
									name="duration"
									type="number"
									defaultValue={series ? (series.durationMinutes ?? "") : 60}
									min={1}
									max={1440}
								/>
							</Field>
						</FieldGroup>
						{!occurrence && (
							<RepeatFields
								startDate={date}
								startsAt={time}
								timeZone={zone}
								rule={rule}
								onChange={setRule}
							/>
						)}
						{!occurrence && (
							<FieldGroup className="gap-2">
								<Field>
									<FieldLabel htmlFor="series-visibility-days">
										<Localized str="series.visibilityDays" />
									</FieldLabel>
									<Input
										id="series-visibility-days"
										name="visibilityDays"
										type="number"
										min={Math.max(1, Number(warningDays))}
										max={365}
										defaultValue={series?.visibilityDays ?? 30}
										aria-describedby="visibility-help"
										required
									/>
									<FieldDescription id="visibility-help">
										<Localized str="series.visibilityHelp" />
									</FieldDescription>
								</Field>
								<FieldGroup className="sm:flex-row">
									<Field>
										<FieldLabel htmlFor="series-reminder-days">
											<Localized str="series.reminderDays" />
										</FieldLabel>
										<Input
											id="series-reminder-days"
											name="reminderDays"
											type="number"
											min={0}
											max={365}
											required
											value={warningDays}
											onChange={(event) => setWarningDays(event.target.value)}
											aria-describedby="reminder-help"
										/>
									</Field>
									<Field>
										<FieldLabel htmlFor="series-severe-days">
											<Localized str="series.severeDays" />
										</FieldLabel>
										<Input
											id="series-severe-days"
											name="severeDays"
											type="number"
											required
											min={0}
											max={severeMax}
											disabled={!severeMax}
											key={severeMax ? "enabled" : "disabled"}
											defaultValue={severeMax ? (series?.severeDays ?? 3) : 0}
											aria-describedby="reminder-help"
										/>
									</Field>
								</FieldGroup>
								<FieldDescription id="reminder-help">
									<Localized str="series.reminderHelp" />
								</FieldDescription>
							</FieldGroup>
						)}
						{series && !occurrence && (
							<FieldLabel>
								<Checkbox
									checked={active}
									onCheckedChange={(checked) => setActive(checked === true)}
								/>
								<Localized str="series.active" />
							</FieldLabel>
						)}
						<TeamFields
							church={church}
							onChange={setTeams}
							teams={teams}
							templates={teamTemplates}
						/>
						{volunteers.length > 0 && (
							<Field>
								<FieldLabel htmlFor="series-invite">
									<Localized str="series.invite" />
								</FieldLabel>
								<NativeSelect
									id="series-invite"
									value={selected?.teamMembershipId ?? ""}
									onChange={(e) => setMemberId(e.target.value)}
								>
									<NativeSelectOption value="">
										<Localized str="series.noInvite" />
									</NativeSelectOption>
									{volunteers.map((v) => (
										<NativeSelectOption
											key={v.teamMembershipId}
											value={v.teamMembershipId}
											label={`${v.name} · ${church.ministries.flatMap((m) => m.teams).find((t) => t.id === v.teamId)?.name}`}
										/>
									))}
								</NativeSelect>
							</Field>
						)}
						{inviteTeam && inviteTeam.roles.length > 0 && (
							<Field>
								<FieldLabel htmlFor="invite-role">
									<Localized str="planning.role" />
								</FieldLabel>
								<NativeSelect id="invite-role" name="role" key={inviteTeam.teamId}>
									{inviteTeam.roles.map((r, index) => (
										<NativeSelectOption key={index} value={r.name.trim()} label={r.name} />
									))}
								</NativeSelect>
							</Field>
						)}
					</FieldGroup>
					{error && (
						<Alert variant="destructive">
							<AlertDescription>
								<Localized str="series.error" />
							</AlertDescription>
						</Alert>
					)}
					<DialogFooter className="flex-wrap">
						{occurrence &&
							(confirmCancel ? (
								<Button
									key="confirm-cancel"
									type="submit"
									value="cancel"
									variant="destructive"
									disabled={pending}
									formNoValidate
								>
									<Localized str="series.confirmCancel" />
								</Button>
							) : (
								<Button type="button" variant="ghost" onClick={() => setConfirmCancel(true)}>
									<Localized str="series.cancelDate" />
								</Button>
							))}
						<Button type="button" variant="outline" disabled={pending} onClick={onClose}>
							<Localized str="planning.cancel" />
						</Button>
						<Button type="submit" disabled={pending || locked}>
							<Localized
								str={occurrence ? (selected ? "series.send" : "planning.saveDraft") : "series.save"}
							/>
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
