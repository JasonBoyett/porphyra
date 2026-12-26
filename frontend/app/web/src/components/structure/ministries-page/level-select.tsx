import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Localized, useSimpleLocalizedString } from "@/localization"
import type { SchedulingLevel } from "./types"

type LevelSelectProps = {
	id: string
	level: SchedulingLevel
	onChange: (level: SchedulingLevel) => void
}

/** Choose how much scheduling detail a ministry uses; simpler is the default. */
export const LevelSelect = ({ id, level, onChange }: LevelSelectProps) => {
	const labels: Record<SchedulingLevel, string> = {
		basic: useSimpleLocalizedString("structure.ministries.level.basic"),
		detailed: useSimpleLocalizedString("structure.ministries.level.detailed"),
		standard: useSimpleLocalizedString("structure.ministries.level.standard"),
		team_roles: useSimpleLocalizedString("structure.ministries.level.team_roles"),
	}

	return (
		<Field>
			<FieldLabel htmlFor={id}>
				<Localized str="structure.ministries.level" />
			</FieldLabel>
			<NativeSelect
				id={id}
				onChange={(event) => onChange(event.target.value as SchedulingLevel)}
				value={level}
			>
				{(Object.keys(labels) as SchedulingLevel[]).map((option) => (
					<NativeSelectOption key={option} label={labels[option]} value={option} />
				))}
			</NativeSelect>
			<FieldDescription>
				<Localized str={`structure.ministries.levelHelp.${level}`} />
			</FieldDescription>
		</Field>
	)
}
