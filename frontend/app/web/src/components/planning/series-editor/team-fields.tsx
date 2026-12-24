import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { ComputedText, Localized, useSimpleLocalizedString } from "@/localization"
import { rolesToDrafts } from "./team-drafts"
import { TeamSetupFields } from "./team-setup-fields"
import type { TeamDraft, TeamFieldsProps, TeamTemplate } from "./types"

/** Point at a template, or keep what it described as the team's own setup. */
function setupFrom(
	templates: TeamTemplate[],
	templateId: string,
	current: TeamDraft,
): Partial<TeamDraft> {
	const source = templates.find((template) => template.id === (templateId || current.templateId))
	if (!source) return { templateId: null }
	return {
		templateId: templateId || null,
		roles: rolesToDrafts(source.roles),
		notes: source.notes,
		callTimeOffsetMinutes: source.callTimeOffsetMinutes,
	}
}

export function TeamFields({
	church,
	teams,
	onChange,
	idPrefix = "",
	templates = [],
	extra,
	label,
}: TeamFieldsProps) {
	const ownSetup = useSimpleLocalizedString("teamTemplates.ownSetup")
	if (!church.ministries.some((m) => m.teams.length)) return null
	return (
		<FieldSet>
			<FieldLegend>
				<Localized str="series.teams" />
			</FieldLegend>
			{church.ministries.flatMap((ministry) =>
				ministry.teams.flatMap((team) => {
					const choices = templates.filter((template) => template.teamId === team.id)
					const included = teams.filter((item) => item.teamId === team.id)
					// Two crews of one team are listed as the separate teams they are.
					return (included.length > 0 ? included : [undefined]).map((item) => {
						const id = `${idPrefix}${team.id}${included.length > 1 ? `-${item?.shiftId}` : ""}`
						const name = (item && label?.(item, team.name)) ?? team.name
						const update = (changes: Partial<TeamDraft>) =>
							onChange(teams.map((t) => (t === item ? { ...t, ...changes } : t)))
						return (
							<FieldSet key={id} className="gap-3">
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
									<ComputedText value={`${ministry.name} · ${name}`} />
								</FieldLabel>
								{item && (
									<FieldSet className="gap-3 border-s ps-4">
										{choices.length > 0 && (
											<Field>
												<FieldLabel htmlFor={`${id}-template`}>
													<Localized str="teamTemplates.setUpFrom" />
												</FieldLabel>
												<NativeSelect
													id={`${id}-template`}
													onChange={(event) => update(setupFrom(choices, event.target.value, item))}
													value={item.templateId ?? ""}
												>
													<NativeSelectOption label={ownSetup} value="" />
													{choices.map((template) => (
														<NativeSelectOption
															key={template.id}
															label={template.name}
															value={template.id}
														/>
													))}
												</NativeSelect>
											</Field>
										)}
										{!item.templateId && (
											<TeamSetupFields idPrefix={id} onChange={update} setup={item} />
										)}
										{extra?.(item, team.name)}
									</FieldSet>
								)}
							</FieldSet>
						)
					})
				}),
			)}
		</FieldSet>
	)
}
