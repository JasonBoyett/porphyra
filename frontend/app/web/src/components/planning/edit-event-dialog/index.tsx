import type { FormEvent } from "react"

import { DoorFields } from "@/components/planning/event-doors/door-fields"
import { doorsFromForm } from "@/components/planning/event-doors/input"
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
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { dateTimeLocalValue } from "@/lib/date-time"
import { Localized } from "@/localization"
import type { EditEventDialogProps, EditEventInput } from "./types"

const inputFromForm = (form: HTMLFormElement, props: EditEventDialogProps): EditEventInput => {
	const data = new FormData(form)
	const campusId = String(data.get("campusId"))
	const campus = props.campuses.find((candidate) => candidate.id === campusId)
	if (campus === undefined) throw new Error("The selected campus is unavailable.")
	const campusChanged = campus.id !== props.event.campusId
	const timeZone = campusChanged ? campus.location.timeZone : props.event.timeZone
	const endsAt = String(data.get("endsAt"))

	return {
		...doorsFromForm(data),
		campusId,
		description: props.event.description,
		endsAt: endsAt === "" ? null : { local: endsAt },
		startsAt: { local: String(data.get("startsAt")) },
		timeZone,
		timezoneChange: campusChanged ? "preserve_wall_time" : undefined,
		title: String(data.get("title")),
	}
}

export const EditEventDialog = (props: EditEventDialogProps) => {
	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		await props.onSave(inputFromForm(event.currentTarget, props))
	}

	return (
		<Dialog open onOpenChange={(open) => !open && props.onClose()}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
				<form className="flex flex-col gap-6" onSubmit={submit}>
					<DialogHeader>
						<DialogTitle>
							<Localized str="planning.editEvent" />
						</DialogTitle>
						<DialogDescription>
							<Localized str="planning.editEventDescription" />
						</DialogDescription>
					</DialogHeader>

					<FieldGroup>
						<Field>
							<FieldLabel htmlFor="edit-event-title">
								<Localized str="planning.eventTitle" />
							</FieldLabel>
							<Input defaultValue={props.event.title} id="edit-event-title" name="title" required />
						</Field>

						<Field>
							<FieldLabel htmlFor="edit-event-campus">
								<Localized str="planning.campus" />
							</FieldLabel>
							<NativeSelect
								defaultValue={props.event.campusId}
								id="edit-event-campus"
								name="campusId"
								required
							>
								{props.campuses.map((campus) => (
									<NativeSelectOption key={campus.id} label={campus.name} value={campus.id} />
								))}
							</NativeSelect>
						</Field>

						<div className="grid gap-4 sm:grid-cols-2">
							<Field>
								<FieldLabel htmlFor="edit-event-starts-at">
									<Localized str="planning.startsAt" />
								</FieldLabel>
								<Input
									defaultValue={dateTimeLocalValue(props.event.startsAt, props.event.timeZone)}
									id="edit-event-starts-at"
									name="startsAt"
									required
									type="datetime-local"
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="edit-event-ends-at">
									<Localized str="planning.endsAtOptional" />
								</FieldLabel>
								<Input
									defaultValue={dateTimeLocalValue(props.event.endsAt, props.event.timeZone)}
									id="edit-event-ends-at"
									name="endsAt"
									type="datetime-local"
								/>
							</Field>
						</div>
						<DoorFields event={props.event} />
					</FieldGroup>

					<DialogFooter>
						<Button
							disabled={props.isPending}
							onClick={props.onClose}
							type="button"
							variant="outline"
						>
							<Localized str="planning.cancel" />
						</Button>
						<Button disabled={props.isPending} type="submit">
							<Localized str="planning.saveChanges" />
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
