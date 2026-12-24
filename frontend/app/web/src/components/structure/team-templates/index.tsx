import { useState } from "react"

import type { TeamTemplate } from "@/components/planning/series-editor/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ComputedText, Localized } from "@/localization"
import { DeleteConfirmation } from "../delete-confirmation"
import { TeamTemplateEditor } from "./team-template-editor"
import type { TeamTemplatesProps } from "./types"

type OpenEditor = { template?: TeamTemplate }

/** A team's reusable setups, which any session can point at. */
export function TeamTemplates({ templates, actions }: TeamTemplatesProps) {
	const [editor, setEditor] = useState<OpenEditor | null>(null)
	const [deletingId, setDeletingId] = useState<string | null>(null)

	return (
		<Card>
			<CardHeader>
				<CardTitle className="font-serif text-2xl">
					<Localized str="teamTemplates.title" />
				</CardTitle>
				<CardDescription>
					<Localized str="teamTemplates.help" />
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col items-start gap-4">
				{templates.length === 0 && (
					<p className="text-sm text-muted-foreground">
						<Localized str="teamTemplates.none" />
					</p>
				)}
				<ul className="flex w-full flex-col divide-y">
					{templates.map((template) => (
						<li className="flex flex-col gap-3 py-3" key={template.id}>
							<div className="flex flex-wrap items-center justify-between gap-3">
								<div className="flex flex-col gap-1">
									<h3 className="font-medium">
										<ComputedText value={template.name} />
									</h3>
									<span className="text-sm text-muted-foreground">
										<Localized
											pluralize
											str="teamTemplates.usedBy"
											values={{ count: template.upcomingCount }}
										/>
									</span>
									<span className="flex flex-wrap gap-1">
										{Object.entries(template.roles).map(([name, role]) => (
											<Badge key={name} variant="secondary">
												<ComputedText value={`${name} · ${role.count}`} />
											</Badge>
										))}
									</span>
								</div>
								{actions && (
									<div className="flex gap-2">
										<Button onClick={() => setEditor({ template })} size="sm" variant="outline">
											<Localized str="templates.edit" />
										</Button>
										<Button onClick={() => setDeletingId(template.id)} size="sm" variant="ghost">
											<Localized str="structure.delete" />
										</Button>
									</div>
								)}
							</div>
							{actions && deletingId === template.id && (
								<>
									<p className="text-sm text-muted-foreground">
										<Localized str="teamTemplates.deleteHelp" />
									</p>
									<DeleteConfirmation
										blockedMessage={<Localized str="teamTemplates.deleteBlocked" />}
										name={template.name}
										onCancel={() => setDeletingId(null)}
										onConfirm={() => actions.onDelete(template.id)}
									/>
								</>
							)}
						</li>
					))}
				</ul>
				{actions && (
					<Button onClick={() => setEditor({})} variant="outline">
						<Localized str="teamTemplates.new" />
					</Button>
				)}
			</CardContent>
			{editor && actions && (
				<TeamTemplateEditor
					onClose={() => setEditor(null)}
					onSave={actions.onSave}
					template={editor.template}
				/>
			)}
		</Card>
	)
}
