import { useId } from "react"

import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { dateTimeLocalValue } from "@/lib/date-time"
import { Localized } from "@/localization"
import type { DoorFieldsProps } from "./types"

export function DoorFields({ event }: DoorFieldsProps) {
	const id = useId()
	return (
		<div className="grid gap-4 sm:grid-cols-2">
			<Field>
				<FieldLabel htmlFor={`${id}-building`}>
					<Localized str="planning.buildingOpensOptional" />
				</FieldLabel>
				<Input
					defaultValue={event && dateTimeLocalValue(event.buildingOpensAt, event.timeZone)}
					id={`${id}-building`}
					name="buildingOpensAt"
					type="datetime-local"
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-doors`}>
					<Localized str="planning.publicDoorsOptional" />
				</FieldLabel>
				<Input
					defaultValue={event && dateTimeLocalValue(event.publicDoorsAt, event.timeZone)}
					id={`${id}-doors`}
					name="publicDoorsAt"
					type="datetime-local"
				/>
			</Field>
		</div>
	)
}
