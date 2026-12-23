import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Localized, LocalizationScope } from "@/localization"
import { ShiftChoices } from "./shift-choices"
import type { ShiftDraft, ShiftEditorProps } from "./types"

/** Named groups of sessions that whole-shift teams are invited to together. */
export function ShiftEditor({ sessions, teams, shifts, onChange }: ShiftEditorProps) {
	const update = (key: string, changes: Partial<ShiftDraft>) =>
		onChange(shifts.map((shift) => (shift.key === key ? { ...shift, ...changes } : shift)))

	return (
		<LocalizationScope name="planning.shifts">
			<div className="flex flex-col gap-3">
				<p className="text-sm text-muted-foreground">
					<Localized str="shifts.help" />
				</p>
				{shifts.map((shift) => (
					<FieldGroup className="gap-3 rounded-lg border p-4" key={shift.key}>
						<Field>
							<FieldLabel htmlFor={"shift-name-" + shift.key}>
								<Localized str="shifts.name" />
							</FieldLabel>
							<Input
								id={"shift-name-" + shift.key}
								maxLength={200}
								onChange={(event) => update(shift.key, { name: event.target.value })}
								required
								value={shift.name}
							/>
						</Field>
						<ShiftChoices
							idPrefix={shift.key + "-session-"}
							legend={<Localized str="shifts.sessions" />}
							onChange={(sessionKeys) => update(shift.key, { sessionKeys })}
							options={sessions.map((session) => ({ id: session.key, name: session.name }))}
							selected={shift.sessionKeys}
						/>
						{shift.sessionKeys.length === 0 && (
							<p className="text-sm text-destructive" role="alert">
								<Localized str="shifts.needsSession" />
							</p>
						)}
						{teams.length > 0 && (
							<ShiftChoices
								idPrefix={shift.key + "-team-"}
								legend={<Localized str="shifts.teams" />}
								onChange={(teamIds) => update(shift.key, { teamIds })}
								options={teams}
								selected={shift.teamIds}
							/>
						)}
						<Button
							onClick={() => onChange(shifts.filter((item) => item.key !== shift.key))}
							size="sm"
							type="button"
							variant="ghost"
						>
							<Localized str="shifts.remove" />
						</Button>
					</FieldGroup>
				))}
				<Button
					disabled={shifts.length >= 50}
					onClick={() =>
						onChange([
							...shifts,
							{ key: crypto.randomUUID(), name: "", sessionKeys: [], teamIds: [] },
						])
					}
					type="button"
					variant="outline"
				>
					<Localized str="shifts.add" />
				</Button>
			</div>
		</LocalizationScope>
	)
}
