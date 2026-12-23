import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ComputedText, Localized } from "@/localization"
import type { TeamDraft, TeamFieldsProps } from "./types"

export function TeamFields({ church, teams, onChange, idPrefix = "" }: TeamFieldsProps) {
	if (!church.ministries.some((m) => m.teams.length)) return null
	return (
		<FieldSet>
			<FieldLegend>
				<Localized str="series.teams" />
			</FieldLegend>
			{church.ministries.flatMap((ministry) =>
				ministry.teams.map((team) => {
					const item = teams.find((t) => t.teamId === team.id)
					const update = (changes: Partial<TeamDraft>) =>
						onChange(teams.map((t) => (t === item ? { ...t, ...changes } : t)))
					return (
						<FieldSet key={team.id} className="gap-3">
							<FieldLabel>
								<Checkbox
									checked={!!item}
									onCheckedChange={(checked) =>
										onChange(
											checked
												? [...teams, { teamId: team.id, roles: [] }]
												: teams.filter((t) => t !== item),
										)
									}
								/>
								<ComputedText value={`${ministry.name} · ${team.name}`} />
							</FieldLabel>
							{item && (
								<FieldSet className="gap-3 border-s ps-4">
									<Field>
										<FieldLabel htmlFor={`${idPrefix}${team.id}-call`}>
											<Localized str="series.offset" />
										</FieldLabel>
										<Input
											type="number"
											min={-10080}
											max={10080}
											id={`${idPrefix}${team.id}-call`}
											value={item.callTimeOffsetMinutes == null ? "" : -item.callTimeOffsetMinutes}
											onChange={(e) =>
												update({
													callTimeOffsetMinutes:
														e.target.value === "" ? null : -Number(e.target.value),
												})
											}
										/>
									</Field>
									<Field>
										<FieldLabel htmlFor={`${idPrefix}${team.id}-notes`}>
											<Localized str="series.notes" />
										</FieldLabel>
										<Input
											id={`${idPrefix}${team.id}-notes`}
											value={item.notes?.join("; ") ?? ""}
											onChange={(e) => update({ notes: e.target.value ? [e.target.value] : [] })}
										/>
									</Field>
									{item.roles.map((role, index) => {
										const setRole = (patch: Partial<typeof role>) =>
											update({
												roles: item.roles.map((r) => (r === role ? { ...r, ...patch } : r)),
											})
										const id = `${idPrefix}${team.id}-${index}`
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
													onClick={() => update({ roles: item.roles.filter((r) => r !== role) })}
												>
													<Localized str="series.remove" />
												</Button>
											</Field>
										)
									})}
									<Button
										type="button"
										variant="outline"
										onClick={() => update({ roles: [...item.roles, { name: "", count: 1 }] })}
									>
										<Localized str="series.addRole" />
									</Button>
								</FieldSet>
							)}
						</FieldSet>
					)
				}),
			)}
		</FieldSet>
	)
}
