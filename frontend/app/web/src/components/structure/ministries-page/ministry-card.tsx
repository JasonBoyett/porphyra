import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { Users } from "lucide-react"

import { AddNameForm } from "@/components/church-workspace/add-name-form"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ComputedText, Localized } from "@/localization"
import { DeleteConfirmation } from "../delete-confirmation"
import { InlineRename } from "../inline-rename"
import { LevelSelect } from "./level-select"
import type { MinistryCardProps } from "./types"

type Mode = "view" | "rename" | "delete"

/** One ministry with its teams, scheduling detail and quick team creation. */
export const MinistryCard = ({ actions, churchId, ministry }: MinistryCardProps) => {
	const [mode, setMode] = useState<Mode>("view")

	return (
		<Card>
			<CardContent className="flex flex-col gap-5 pt-6">
				<div className="flex items-start justify-between gap-3">
					<div className="flex min-w-0 flex-1 items-center gap-3">
						<div className="rounded-lg bg-primary/10 p-2 text-primary">
							<Users />
						</div>
						{mode === "rename" && actions ? (
							<div className="min-w-0 flex-1">
								<InlineRename
									id={`rename-ministry-${ministry.id}`}
									name={ministry.name}
									onCancel={() => setMode("view")}
									onSave={(name) => actions.onRenameMinistry(ministry.id, name)}
								/>
							</div>
						) : (
							<div className="min-w-0">
								<h2 className="font-serif text-xl font-bold">
									<ComputedText value={ministry.name} />
								</h2>
								<Badge variant="secondary">
									<Localized
										pluralize
										str="structure.ministries.teamCount"
										values={{ count: ministry.teams.length }}
									/>
								</Badge>
							</div>
						)}
					</div>
					{mode === "view" && actions && (
						<div className="flex shrink-0 gap-1">
							<Button onClick={() => setMode("rename")} size="sm" variant="ghost">
								<Localized str="structure.rename" />
							</Button>
							<Button onClick={() => setMode("delete")} size="sm" variant="ghost">
								<Localized str="structure.delete" />
							</Button>
						</div>
					)}
				</div>

				{mode === "delete" && actions && (
					<DeleteConfirmation
						blockedMessage={<Localized str="structure.deleteMinistryBlocked" />}
						name={ministry.name}
						onCancel={() => setMode("view")}
						onConfirm={() => actions.onDeleteMinistry(ministry.id)}
					/>
				)}

				{ministry.teams.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						<Localized str="structure.ministries.noTeams" />
					</p>
				) : (
					<ul className="flex flex-wrap gap-2">
						{ministry.teams.map((team) => (
							<li key={team.id}>
								<Button asChild size="sm" variant="secondary">
									<Link
										params={{ churchId, teamId: team.id }}
										to="/app/planning/$churchId/teams/$teamId"
									>
										<ComputedText value={team.name} />
										<span className="text-muted-foreground">
											<ComputedText value={team.memberCount} />
										</span>
									</Link>
								</Button>
							</li>
						))}
					</ul>
				)}

				{actions && (
					<>
						<AddNameForm
							errorMessage={<Localized str="structure.nameTaken" />}
							id={`ministry-new-team-${ministry.id}`}
							label={
								<Localized
									str={
										ministry.teams.length === 0
											? "structure.ministries.addFirstTeam"
											: "structure.ministries.addTeam"
									}
								/>
							}
							onSubmit={(name) => actions.onCreateTeam(ministry.id, name)}
							submitLabel={<Localized str="structure.ministries.addTeam" />}
						/>

						<LevelSelect
							id={`ministry-level-${ministry.id}`}
							level={ministry.schedulingLevel}
							onChange={(level) => void actions.onSetLevel(ministry.id, level)}
						/>
					</>
				)}
			</CardContent>
		</Card>
	)
}
