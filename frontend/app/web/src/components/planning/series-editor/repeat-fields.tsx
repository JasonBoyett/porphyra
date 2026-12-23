import { useState } from "react"
import type { Recurrence } from "@porphyra/frontend/api/types"
import { Field, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { calendarRule, weekdays } from "@/lib/recurrence"
import { ComputedText, Localized, useTranslation } from "@/localization"
import type { RepeatFieldsProps } from "./types"

const positions = ["first", "second", "third", "fourth", "fifth", "last"] as const
const units = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const

export function RepeatFields({ startDate, startsAt, timeZone, rule, onChange }: RepeatFieldsProps) {
	const { activeLocale } = useTranslation()
	const [end, setEnd] = useState(rule.until ? "until" : rule.count ? "count" : "never")
	const change = (values: Partial<Recurrence>) => onChange({ ...rule, ...values })
	const days = rule.byday ?? []
	const date = new Date(`${startDate}T00:00Z`)
	const defaultDay = weekdays[(date.getUTCDay() + 6) % 7] ?? "MO"
	const monthly = rule.freq === "MONTHLY"
	const dayLabel = (i: number) =>
		new Intl.DateTimeFormat(activeLocale, { weekday: "short", timeZone: "UTC" }).format(
			new Date(Date.UTC(2024, 0, i + 1)),
		)
	const preview: string[] = []
	if (
		startDate &&
		startsAt &&
		rule.interval > 0 &&
		rule.interval <= 100 &&
		Number.isInteger(rule.interval)
	) {
		const formatter = new Intl.DateTimeFormat(activeLocale, {
			weekday: "short",
			month: "short",
			day: "numeric",
			year: "numeric",
			timeZone: "UTC",
		})
		const today = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date())
		calendarRule({ startDate, startsAt, recurrence: rule }).all((day) => {
			if (day.toISOString().slice(0, 10) >= today) preview.push(formatter.format(day))
			return preview.length < 3
		})
	}
	return (
		<FieldSet>
			<Field orientation="horizontal">
				<Field>
					<FieldLabel htmlFor="interval">
						<Localized str="series.interval" />
					</FieldLabel>
					<Input
						type="number"
						id="interval"
						min={1}
						max={100}
						value={rule.interval || ""}
						required
						onChange={(e) => change({ interval: Number(e.target.value) })}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor="frequency">
						<Localized str="series.frequency" />
					</FieldLabel>
					<NativeSelect
						id="frequency"
						value={rule.freq}
						onChange={(e) => change({ freq: e.target.value as Recurrence["freq"], byday: [] })}
					>
						{units.map((unit) => (
							<NativeSelectOption key={unit} value={unit}>
								<Localized str={`series.${unit}`} />
							</NativeSelectOption>
						))}
					</NativeSelect>
				</Field>
			</Field>
			{monthly && (
				<Field>
					<FieldLabel htmlFor="repeat-on">
						<Localized str="series.repeatOn" />
					</FieldLabel>
					<NativeSelect
						id="repeat-on"
						value={days.length ? "position" : "date"}
						onChange={(e) => change({ byday: e.target.value === "date" ? [] : [`1${defaultDay}`] })}
					>
						<NativeSelectOption value="date">
							<Localized str="series.startDay" />
						</NativeSelectOption>
						<NativeSelectOption value="position">
							<Localized str="series.ordinal" />
						</NativeSelectOption>
					</NativeSelect>
				</Field>
			)}
			{monthly && days.length > 0 && (
				<FieldSet>
					<ToggleGroup
						type="multiple"
						variant="outline"
						className="flex-wrap"
						value={days.map((day) => day.slice(0, -2))}
						onValueChange={(values) => {
							if (values.length) change({ byday: values.map((value) => value + days[0].slice(-2)) })
						}}
					>
						{positions.map((position, index) => (
							<ToggleGroupItem
								key={position}
								value={position === "last" ? "-1" : String(index + 1)}
							>
								<Localized str={`series.${position}`} />
							</ToggleGroupItem>
						))}
					</ToggleGroup>
					<ToggleGroup
						type="single"
						variant="outline"
						value={days[0].slice(-2)}
						onValueChange={(value) => {
							if (value) change({ byday: days.map((day) => day.slice(0, -2) + value) })
						}}
					>
						{weekdays.map((code, i) => (
							<ToggleGroupItem key={code} value={code}>
								<ComputedText value={dayLabel(i)} />
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				</FieldSet>
			)}
			{rule.freq === "WEEKLY" && (
				<FieldSet>
					<FieldLegend>
						<Localized str="series.repeatOn" />
					</FieldLegend>
					<ToggleGroup
						type="multiple"
						variant="outline"
						value={days.length ? days : [defaultDay]}
						onValueChange={(values) => {
							if (values.length) change({ byday: values })
						}}
					>
						{weekdays.map((code, i) => (
							<ToggleGroupItem key={code} value={code}>
								<ComputedText value={dayLabel(i)} />
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				</FieldSet>
			)}
			<Field>
				<FieldLabel htmlFor="end">
					<Localized str="series.ends" />
				</FieldLabel>
				<NativeSelect
					id="end"
					value={end}
					onChange={(e) => {
						setEnd(e.target.value)
						change({ until: null, count: e.target.value === "count" ? 10 : null })
					}}
				>
					{(["never", "until", "count"] as const).map((value) => (
						<NativeSelectOption key={value} value={value}>
							<Localized str={`series.${value}`} />
						</NativeSelectOption>
					))}
				</NativeSelect>
				{end === "until" && (
					<Input
						type="date"
						min={startDate}
						required
						aria-labelledby="end"
						value={rule.until ?? ""}
						onChange={(e) => change({ until: e.target.value })}
					/>
				)}
				{end === "count" && (
					<Input
						type="number"
						min={1}
						max={10000}
						required
						aria-labelledby="end"
						value={rule.count || ""}
						onChange={(e) => change({ count: Number(e.target.value) })}
					/>
				)}
			</Field>
			<div className="rounded-lg bg-muted p-3 text-sm" aria-live="polite">
				<strong>
					<Localized str="series.preview" />
				</strong>
				<p>
					{preview.length ? (
						<ComputedText value={preview.join(" · ")} />
					) : (
						<Localized str="series.none" />
					)}
				</p>
			</div>
		</FieldSet>
	)
}
