import { useState, type FormEvent } from "react"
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
import { datePartInTimeZone, timePartInTimeZone } from "@/lib/date-time"
import { Localized, useSimpleLocalizedString } from "@/localization"
import { isOnlyOneThatDay } from "./layout"
import type { SessionEditorProps } from "./types"

const dayMs = 86_400_000

/** Calendar dates, compared as dates so clock changes never matter. */
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / dayMs

const addDays = (date: string, days: number) =>
	new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10)

export function SessionEditor({ event, session, onSave, onClose }: SessionEditorProps) {
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)
	const eventDate = datePartInTimeZone(new Date(event.startsAt), event.timeZone)
	const isOnlyOne = session !== undefined && isOnlyOneThatDay(event, session)
	const automatic = useSimpleLocalizedString("sessions.automatic")
	const earlier = useSimpleLocalizedString("sessions.earlier")
	const later = useSimpleLocalizedString("sessions.later")

	const submit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault()
		const data = new FormData(e.currentTarget)
		const choice = data.get("disambiguation")
		setSaving(true)
		setFailed(false)
		try {
			await onSave({
				id: session?.id,
				name: String(data.get("name")).trim(),
				dayOffset: daysBetween(eventDate, String(data.get("date"))),
				localStart: String(data.get("localStart")),
				durationMinutes: data.get("durationMinutes") ? Number(data.get("durationMinutes")) : null,
				isPublic: data.has("isPublic"),
				disambiguation: choice === "earlier" || choice === "later" ? choice : undefined,
			})
			onClose()
		} catch {
			setFailed(true)
			setSaving(false)
		}
	}

	return (
		<Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto">
				<form onSubmit={submit} className="flex flex-col gap-5">
					<DialogHeader>
						<DialogTitle>
							<Localized str={session ? "sessions.edit" : "sessions.add"} />
						</DialogTitle>
						<DialogDescription>
							<Localized str="sessions.anchor" values={{ zone: event.timeZone }} />
							{session && (
								<span className="block">
									<Localized str="sessions.reinvite" />
								</span>
							)}
						</DialogDescription>
					</DialogHeader>
					<FieldGroup className="gap-4">
						<Field>
							<FieldLabel htmlFor="session-name">
								<Localized str="sessions.name" />
							</FieldLabel>
							<Input
								id="session-name"
								name="name"
								defaultValue={session?.name}
								required
								maxLength={200}
								pattern=".*\S.*"
							/>
						</Field>
						<Field>
							<FieldLabel htmlFor="session-day">
								<Localized str="sessions.day" />
							</FieldLabel>
							<Input
								id="session-day"
								name="date"
								defaultValue={addDays(eventDate, session?.dayOffset ?? 0)}
								type="date"
								required
								readOnly={isOnlyOne}
							/>
							{isOnlyOne && (
								<FieldDescription>
									<Localized str="sessions.onlyOneHint" />
								</FieldDescription>
							)}
						</Field>
						<div className="grid gap-4 sm:grid-cols-2">
							<Field>
								<FieldLabel htmlFor="session-time">
									<Localized str="planning.startsAt" />
								</FieldLabel>
								<Input
									id="session-time"
									name="localStart"
									type="time"
									required
									defaultValue={
										session?.localStart.slice(0, 5) ??
										timePartInTimeZone(event.startsAt, event.timeZone)
									}
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="session-duration">
									<Localized str="sessions.duration" />
								</FieldLabel>
								<Input
									id="session-duration"
									name="durationMinutes"
									type="number"
									min={1}
									defaultValue={session?.durationMinutes ?? ""}
								/>
							</Field>
						</div>
						<Field orientation="horizontal">
							<Checkbox
								defaultChecked={session?.isPublic ?? false}
								id="session-public"
								name="isPublic"
							/>
							<FieldLabel htmlFor="session-public">
								<Localized str="sessions.public" />
							</FieldLabel>
						</Field>
						<Field>
							<FieldLabel htmlFor="session-fold">
								<Localized str="sessions.fold" />
							</FieldLabel>
							<NativeSelect
								id="session-fold"
								name="disambiguation"
								defaultValue={session?.disambiguation ?? ""}
							>
								<NativeSelectOption label={automatic} value="" />
								<NativeSelectOption label={earlier} value="earlier" />
								<NativeSelectOption label={later} value="later" />
							</NativeSelect>
						</Field>
					</FieldGroup>
					{failed && (
						<Alert variant="destructive">
							<AlertDescription>
								<Localized str="sessions.failed" />
							</AlertDescription>
						</Alert>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" disabled={saving} onClick={onClose}>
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
