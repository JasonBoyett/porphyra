import type { ReactNode } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { ComputedText } from "@/localization"

type ShiftChoicesProps = {
	idPrefix: string
	legend: ReactNode
	options: { id: string; name: string }[]
	selected: string[]
	onChange: (selected: string[]) => void
}

export function ShiftChoices({ idPrefix, legend, options, selected, onChange }: ShiftChoicesProps) {
	return (
		<FieldSet className="gap-2">
			<FieldLegend variant="label">{legend}</FieldLegend>
			<div className="flex flex-wrap gap-x-4 gap-y-2">
				{options.map((option) => (
					<Field className="w-auto" key={option.id} orientation="horizontal">
						<Checkbox
							checked={selected.includes(option.id)}
							id={idPrefix + option.id}
							onCheckedChange={(checked) =>
								onChange(
									checked === true
										? [...selected, option.id]
										: selected.filter((id) => id !== option.id),
								)
							}
						/>
						<FieldLabel htmlFor={idPrefix + option.id}>
							<ComputedText value={option.name} />
						</FieldLabel>
					</Field>
				))}
			</div>
		</FieldSet>
	)
}
