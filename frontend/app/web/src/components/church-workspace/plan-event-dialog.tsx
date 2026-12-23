import { useState, type FormEvent } from "react"
import { AlertCircle, ArrowRightIcon } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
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
import { Localized } from "@/localization"
import type { ChurchWorkspaceCampus, CreateEventInput } from "./types"

type PlanEventDialogProps = {
	campuses: ChurchWorkspaceCampus[]
	onClose: () => void
	onCreate: (input: CreateEventInput) => Promise<void>
}

const inputFromForm = (
	form: HTMLFormElement,
	campuses: ChurchWorkspaceCampus[],
): CreateEventInput => {
	const data = new FormData(form)
	const campusId = String(data.get("campusId"))
	const campus = campuses.find((candidate) => candidate.id === campusId)
	if (campus === undefined) throw new Error("The selected campus is unavailable.")
	const endsAt = String(data.get("endsAt"))

	return {
		...doorsFromForm(data),
		campusId,
		description: "",
		endsAt: endsAt === "" ? null : { local: endsAt },
		startsAt: { local: String(data.get("startsAt")) },
		timeZone: campus.location.timeZone,
		title: String(data.get("title")).trim(),
	}
}

/** Collects event basics, then hands off to the event setup flow on success. */
export const PlanEventDialog = ({ campuses, onClose, onCreate }: PlanEventDialogProps) => {
	const [isSaving, setIsSaving] = useState(false)
	const [hasError, setHasError] = useState(false)

	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		setIsSaving(true)
		setHasError(false)
		try {
			await onCreate(inputFromForm(event.currentTarget, campuses))
		} catch {
			setHasError(true)
			setIsSaving(false)
		}
	}

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
				<form className="flex flex-col gap-6" onSubmit={submit}>
					<DialogHeader>
						<DialogTitle>
							<Localized str="churchWorkspace.eventDialogTitle" />
						</DialogTitle>
						<DialogDescription>
							<Localized str="churchWorkspace.eventDialogDescription" />
						</DialogDescription>
					</DialogHeader>

					<FieldGroup>
						<Field>
							<FieldLabel htmlFor="workspace-event-title">
								<Localized str="planning.eventTitle" />
							</FieldLabel>
							<Input id="workspace-event-title" name="title" required />
						</Field>

						<Field>
							<FieldLabel htmlFor="workspace-event-campus">
								<Localized str="planning.campus" />
							</FieldLabel>
							<NativeSelect
								defaultValue={campuses[0]?.id}
								id="workspace-event-campus"
								name="campusId"
								required
							>
								{campuses.map((campus) => (
									<NativeSelectOption key={campus.id} label={campus.name} value={campus.id} />
								))}
							</NativeSelect>
						</Field>

						<div className="grid gap-4 sm:grid-cols-2">
							<Field>
								<FieldLabel htmlFor="workspace-event-starts-at">
									<Localized str="planning.startsAt" />
								</FieldLabel>
								<Input
									id="workspace-event-starts-at"
									name="startsAt"
									required
									type="datetime-local"
								/>
							</Field>

							<Field>
								<FieldLabel htmlFor="workspace-event-ends-at">
									<Localized str="planning.endsAtOptional" />
								</FieldLabel>
								<Input id="workspace-event-ends-at" name="endsAt" type="datetime-local" />
							</Field>
						</div>
						<DoorFields />
					</FieldGroup>

					{hasError && (
						<Alert variant="destructive">
							<AlertCircle />
							<AlertDescription>
								<Localized str="churchWorkspace.unableToCreateEvent" />
							</AlertDescription>
						</Alert>
					)}

					<DialogFooter>
						<Button disabled={isSaving} onClick={onClose} type="button" variant="outline">
							<Localized str="churchWorkspace.cancel" />
						</Button>
						<Button disabled={isSaving} type="submit">
							<Localized
								str={isSaving ? "churchWorkspace.saving" : "churchWorkspace.continueToSetup"}
							/>
							<ArrowRightIcon data-icon="inline-end" />
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
