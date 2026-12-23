import { useState } from "react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Localized, useSimpleLocalizedString } from "@/localization"
import type { TeamDetail, TeamPageActions } from "./types"

type SchedulingUnitProps = {
	unit: TeamDetail["schedulingUnit"]
	/** Missing when the viewer may only look. */
	onChange?: TeamPageActions["onSetSchedulingUnit"]
}

export function SchedulingUnit({ unit, onChange }: SchedulingUnitProps) {
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)
	const label = useSimpleLocalizedString("shifts.unitTitle")

	const change = async (next: TeamDetail["schedulingUnit"]) => {
		setSaving(true)
		setFailed(false)
		try {
			await onChange?.(next)
		} catch {
			setFailed(true)
		} finally {
			setSaving(false)
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle className="font-serif text-2xl">
					<Localized str="shifts.unitTitle" />
				</CardTitle>
				<CardDescription>
					<Localized str={unit === "shift" ? "shifts.byShiftHelp" : "shifts.bySessionHelp"} />
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-3">
				<ToggleGroup
					aria-label={label}
					disabled={!onChange || saving}
					onValueChange={(value) => {
						if (value === "session" || value === "shift") void change(value)
					}}
					spacing={2}
					type="single"
					value={unit}
					variant="outline"
				>
					<ToggleGroupItem value="session">
						<Localized str="shifts.bySession" />
					</ToggleGroupItem>
					<ToggleGroupItem value="shift">
						<Localized str="shifts.byShift" />
					</ToggleGroupItem>
				</ToggleGroup>
				{failed && (
					<p className="text-sm text-destructive" role="alert">
						<Localized str="shifts.unitError" />
					</p>
				)}
			</CardContent>
		</Card>
	)
}
