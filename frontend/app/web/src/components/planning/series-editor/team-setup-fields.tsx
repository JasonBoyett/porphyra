import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Localized } from "@/localization"
import type { TeamSetup, TeamSetupFieldsProps } from "./types"

type RoleDraft = TeamSetup["roles"][number]

/** What a team needs for a session: when to arrive, notes, and roles to fill. */
export function TeamSetupFields({ setup, onChange, idPrefix }: TeamSetupFieldsProps) {
	return (
		<>
			<Field>
				<FieldLabel htmlFor={`${idPrefix}-call`}>
					<Localized str="series.offset" />
				</FieldLabel>
				<Input
					type="number"
					min={-10080}
					max={10080}
					id={`${idPrefix}-call`}
					value={setup.callTimeOffsetMinutes == null ? "" : -setup.callTimeOffsetMinutes}
					onChange={(e) =>
						onChange({
							callTimeOffsetMinutes: e.target.value === "" ? null : -Number(e.target.value),
						})
					}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${idPrefix}-notes`}>
					<Localized str="series.notes" />
				</FieldLabel>
				<Input
					id={`${idPrefix}-notes`}
					value={setup.notes?.join("; ") ?? ""}
					onChange={(e) => onChange({ notes: e.target.value ? [e.target.value] : [] })}
				/>
			</Field>
			{setup.roles.map((role, index) => {
				const setRole = (patch: Partial<RoleDraft>) =>
					onChange({
						roles: setup.roles.map((r) => (r === role ? { ...r, ...patch } : r)),
					})
				const id = `${idPrefix}-${index}`
				return (
					<Field key={id} orientation="horizontal" className="items-end">
						<Field>
							<FieldLabel htmlFor={id}>
								<Localized str="planning.role" />
							</FieldLabel>
							<Input
								id={id}
								required
								pattern=".*\S.*"
								maxLength={100}
								value={role.name}
								onChange={(e) => setRole({ name: e.target.value })}
							/>
						</Field>
						<Field className="max-w-20">
							<FieldLabel htmlFor={`${id}-count`}>
								<Localized str="series.positions" />
							</FieldLabel>
							<Input
								type="number"
								id={`${id}-count`}
								min={1}
								required
								value={role.count || ""}
								onChange={(e) => setRole({ count: Number(e.target.value) })}
							/>
						</Field>
						<Button
							type="button"
							variant="ghost"
							onClick={() => onChange({ roles: setup.roles.filter((r) => r !== role) })}
						>
							<Localized str="series.remove" />
						</Button>
					</Field>
				)
			})}
			<Button
				type="button"
				variant="outline"
				onClick={() => onChange({ roles: [...setup.roles, { name: "", count: 1 }] })}
			>
				<Localized str="series.addRole" />
			</Button>
		</>
	)
}
