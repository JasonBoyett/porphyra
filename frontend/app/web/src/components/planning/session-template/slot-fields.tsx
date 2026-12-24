import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Localized } from "@/localization"
import { TeamFields } from "../series-editor/team-fields"
import type { SlotFieldsProps } from "./types"

/** The selected session's name, time and teams. */
export function SlotFields({
	slot,
	crews,
	teamLabel,
	church,
	teamTemplates,
	onChange,
	onTeamsChange,
	onRemove,
}: SlotFieldsProps) {
	const id = (field: string) => `${field}-${slot.key}`

	return (
		<FieldGroup className="gap-3 rounded-lg border p-4">
			<Field>
				<FieldLabel htmlFor={id("slot")}>
					<Localized str="sessions.name" />
				</FieldLabel>
				<Input
					id={id("slot")}
					maxLength={200}
					onChange={(event) => onChange({ name: event.target.value })}
					required
					value={slot.name}
				/>
			</Field>
			<div className="grid gap-3 sm:grid-cols-3">
				<Field>
					<FieldLabel htmlFor={id("offset")}>
						<Localized str="templates.dayOffset" />
					</FieldLabel>
					<Input
						id={id("offset")}
						defaultValue={slot.dayOffset}
						max={366}
						min={-366}
						onChange={(event) => {
							const dayOffset = event.target.valueAsNumber
							if (Number.isInteger(dayOffset)) onChange({ dayOffset })
						}}
						required
						type="number"
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={id("clock")}>
						<Localized str="planning.startsAt" />
					</FieldLabel>
					<Input
						id={id("clock")}
						onChange={(event) => onChange({ localStart: event.target.value })}
						required
						type="time"
						value={slot.localStart}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={id("duration")}>
						<Localized str="sessions.duration" />
					</FieldLabel>
					<Input
						id={id("duration")}
						max={1440}
						min={1}
						onChange={(event) => onChange({ durationMinutes: Number(event.target.value) || null })}
						type="number"
						value={slot.durationMinutes ?? ""}
					/>
				</Field>
			</div>
			<Field orientation="horizontal">
				<Checkbox
					checked={slot.isPublic}
					id={id("public")}
					onCheckedChange={(checked) => onChange({ isPublic: checked === true })}
				/>
				<FieldLabel htmlFor={id("public")}>
					<Localized str="sessions.public" />
				</FieldLabel>
			</Field>
			<details open={slot.teams.length > 0}>
				<summary className="cursor-pointer text-sm font-medium">
					<Localized str="templates.teams" values={{ count: slot.teams.length }} />
				</summary>
				<div className="pt-3">
					<TeamFields
						church={church}
						extra={crews}
						label={teamLabel}
						idPrefix={slot.key + "-"}
						onChange={onTeamsChange}
						teams={slot.teams}
						templates={teamTemplates}
					/>
				</div>
			</details>
			{onRemove && (
				<Button onClick={onRemove} size="sm" type="button" variant="ghost">
					<Localized str="templates.remove" />
				</Button>
			)}
		</FieldGroup>
	)
}
