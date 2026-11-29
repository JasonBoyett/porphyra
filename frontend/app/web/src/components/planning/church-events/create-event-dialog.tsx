import { useState, type FormEvent, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { ComputedText, Localized } from "@/localization"
import type { CreateCampusEventInput, DashboardChurch } from "./types"

type CreateEventDialogProps = {
	campuses: DashboardChurch["campuses"]
	children: ReactNode
	churchId: string
	isPending: boolean
	onCreateEvent: (input: CreateCampusEventInput) => Promise<unknown>
}

export const CreateEventDialog = ({
	campuses,
	children,
	churchId,
	isPending,
	onCreateEvent,
}: CreateEventDialogProps) => {
	const [isOpen, setIsOpen] = useState(false)

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const form = new FormData(event.currentTarget)
		const startsAt = String(form.get("startsAt"))
		const endsAt = String(form.get("endsAt"))
		await onCreateEvent({
			campusId: String(form.get("campusId")),
			churchId,
			description: "",
			endsAt: endsAt === "" ? null : new Date(endsAt).toISOString(),
			startsAt: new Date(startsAt).toISOString(),
			title: String(form.get("title")),
		})
		setIsOpen(false)
	}

	return (
		<Dialog onOpenChange={setIsOpen} open={isOpen}>
			<DialogTrigger asChild>{children}</DialogTrigger>
			<DialogContent>
				<form className="flex flex-col gap-6" onSubmit={handleSubmit}>
					<DialogHeader>
						<DialogTitle>
							<Localized str="planning.createEvent" />
						</DialogTitle>
						<DialogDescription>
							<Localized str="planning.createEventDescription" />
						</DialogDescription>
					</DialogHeader>

					<FieldGroup>
						<Field>
							<FieldLabel htmlFor="event-title">
								<Localized str="planning.eventTitle" />
							</FieldLabel>
							<Input id="event-title" name="title" required />
						</Field>
						<Field>
							<FieldLabel htmlFor="event-campus">
								<Localized str="planning.campus" />
							</FieldLabel>
							<NativeSelect className="w-full" id="event-campus" name="campusId" required>
								{campuses.map((campus) => (
									<NativeSelectOption key={campus.id} value={campus.id}>
										<ComputedText value={campus.name} />
									</NativeSelectOption>
								))}
							</NativeSelect>
						</Field>
						<div className="grid gap-4 sm:grid-cols-2">
							<Field>
								<FieldLabel htmlFor="event-starts-at">
									<Localized str="planning.startsAt" />
								</FieldLabel>
								<Input id="event-starts-at" name="startsAt" required type="datetime-local" />
							</Field>
							<Field>
								<FieldLabel htmlFor="event-ends-at">
									<Localized str="planning.endsAtOptional" />
								</FieldLabel>
								<Input id="event-ends-at" name="endsAt" type="datetime-local" />
							</Field>
						</div>
					</FieldGroup>

					<DialogFooter>
						<DialogClose asChild>
							<Button disabled={isPending} type="button" variant="outline">
								<Localized str="planning.cancel" />
							</Button>
						</DialogClose>
						<Button disabled={isPending} type="submit">
							<Localized str={isPending ? "planning.creatingEvent" : "planning.createEvent"} />
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
