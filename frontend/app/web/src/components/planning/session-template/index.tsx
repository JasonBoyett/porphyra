import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ComputedText, Localized, useSimpleLocalizedString } from "@/localization"
import { TemplateEditor } from "./template-editor"
import type { SessionTemplateProps } from "./types"

export function SessionTemplate({
	series,
	church,
	templates,
	usage,
	onLink,
	onSave,
	canChangeEveryCampus,
}: SessionTemplateProps) {
	const [editing, setEditing] = useState<"create" | "edit" | null>(null)
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)
	// A campus that already differs stays separate unless someone says otherwise.
	const [chosenScope, setChosenScope] = useState<"every" | "campus">()
	const scope = chosenScope ?? (series.hasOwnTemplate ? "campus" : "every")
	const offersScope = !!series.churchSeriesId && !!canChangeEveryCampus
	const scopeLabel = useSimpleLocalizedString("templates.scope")
	const none = useSimpleLocalizedString("templates.none")
	const linked = templates.find((item) => item.id === series.sessionTemplateId)
	if (!templates.length && !onSave) return null

	const link = async (id: string) => {
		setSaving(true)
		setFailed(false)
		try {
			await onLink(id || null, offersScope && scope === "every")
		} catch {
			setFailed(true)
		} finally {
			setSaving(false)
		}
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>
					<Localized str="templates.title" />
				</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				<div className="flex flex-wrap items-end gap-3">
					<Field className="min-w-0 flex-1 basis-56">
						<FieldLabel htmlFor="series-template">
							<Localized str="templates.use" />
						</FieldLabel>
						<NativeSelect
							id="series-template"
							value={linked?.id ?? ""}
							disabled={saving}
							onChange={(e) => void link(e.target.value)}
						>
							<NativeSelectOption value="" label={none} />
							{templates.map((item) => (
								<NativeSelectOption key={item.id} value={item.id} label={item.name} />
							))}
						</NativeSelect>
					</Field>
					{onSave && linked && (
						<Button variant="outline" onClick={() => setEditing("edit")}>
							<Localized str="templates.edit" />
						</Button>
					)}
					{onSave && (
						<Button variant="outline" onClick={() => setEditing("create")}>
							<Localized str="templates.new" />
						</Button>
					)}
				</div>
				{offersScope && (
					<ToggleGroup
						aria-label={scopeLabel}
						disabled={saving}
						onValueChange={(value) => {
							if (value === "every" || value === "campus") setChosenScope(value)
						}}
						spacing={2}
						type="single"
						value={scope}
						variant="outline"
					>
						<ToggleGroupItem value="every">
							<Localized str="templates.everyCampus" />
						</ToggleGroupItem>
						<ToggleGroupItem value="campus">
							<Localized str="templates.thisCampus" />
						</ToggleGroupItem>
					</ToggleGroup>
				)}
				{series.churchSeriesId && series.hasOwnTemplate && (
					<p className="text-sm text-muted-foreground">
						<Localized str="templates.ownTemplate" />
					</p>
				)}
				<p className="text-sm text-muted-foreground">
					<Localized str="templates.help" />
				</p>
				{failed && (
					<p role="alert">
						<Localized str="templates.error" />
					</p>
				)}
				{linked && (
					<ul className="divide-y">
						{linked.sessions.map((item) => (
							<li key={item.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
								<span className="flex flex-col">
									<ComputedText value={item.name} />
									<ComputedText
										value={church.ministries
											.flatMap((ministry) => ministry.teams)
											.filter((team) => item.teams?.some((t) => t.teamId === team.id))
											.map((team) => team.name)
											.join(", ")}
									/>
								</span>
								<span className="ms-auto">
									<Localized
										str="templates.when"
										values={{ offset: String(item.dayOffset), time: item.localStart.slice(0, 5) }}
									/>
								</span>
								<Localized str={item.isPublic ? "sessions.public" : "sessions.internal"} />
							</li>
						))}
					</ul>
				)}
				{editing && onSave && (
					<TemplateEditor
						series={series}
						church={church}
						template={editing === "edit" ? linked : undefined}
						onClose={() => setEditing(null)}
						onSave={onSave}
						usage={editing === "edit" ? usage : undefined}
					/>
				)}
			</CardContent>
		</Card>
	)
}
