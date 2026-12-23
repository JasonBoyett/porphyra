import { useState } from "react"
import { AlertCircle } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ComputedText, Localized, LocalizationScope } from "@/localization"
import { DeleteConfirmation } from "../delete-confirmation"
import { InlineRename } from "../inline-rename"
import { StructureHeader } from "../structure-header"
import { SchedulingUnit } from "./scheduling-unit"
import type { TeamPageProps } from "./types"

const Stat = ({
	label,
	value,
}: {
	label:
		| "structure.team.eventsStat"
		| "structure.team.membersStat"
		| "structure.team.requirementsStat"
		| "structure.team.staffStat"
	value: number
}) => (
	<Card>
		<CardContent className="pt-6">
			<p className="font-serif text-3xl font-bold">
				<ComputedText value={value} />
			</p>
			<p className="text-sm text-muted-foreground">
				<Localized str={label} />
			</p>
		</CardContent>
	</Card>
)

/** A team's home: who serves on it and what it is attached to. */
export const TeamPage = ({ actions, church, isError, isLoading, team }: TeamPageProps) => {
	const [mode, setMode] = useState<"view" | "rename" | "delete">("view")

	if (isLoading) return null
	if (isError || team === undefined) {
		return (
			<LocalizationScope name="structure-team-unavailable">
				<main className="mx-auto flex max-w-310 flex-col gap-8 px-6 py-12">
					<Alert variant="destructive">
						<AlertCircle />
						<AlertTitle>
							<Localized str="structure.team.unavailable" />
						</AlertTitle>
						<AlertDescription>
							<Localized str="churchWorkspace.unavailableDescription" />
						</AlertDescription>
					</Alert>
				</main>
			</LocalizationScope>
		)
	}

	return (
		<LocalizationScope name="structure-team">
			<main className="mx-auto flex max-w-310 flex-col gap-8 px-6 py-12">
				<StructureHeader
					actions={
						actions &&
						mode === "view" && (
							<div className="flex gap-2">
								<Button onClick={() => setMode("rename")} variant="outline">
									<Localized str="structure.rename" />
								</Button>
								<Button onClick={() => setMode("delete")} variant="ghost">
									<Localized str="structure.delete" />
								</Button>
							</div>
						)
					}
					churchId={church.id}
					churchName={church.name}
					description={
						<Badge variant="secondary">
							<ComputedText value={team.ministryName} />
						</Badge>
					}
					parent={{ label: <Localized str="structure.ministries.title" /> }}
					title={<ComputedText value={team.name} />}
				/>

				{mode === "rename" && actions && (
					<InlineRename
						id="team-rename"
						name={team.name}
						onCancel={() => setMode("view")}
						onSave={actions.onRename}
					/>
				)}

				{mode === "delete" && actions && (
					<DeleteConfirmation
						blockedMessage={<Localized str="structure.deleteTeamBlocked" />}
						name={team.name}
						onCancel={() => setMode("view")}
						onConfirm={actions.onDelete}
					/>
				)}

				<section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
					<Stat label="structure.team.membersStat" value={team.members.length} />
					<Stat label="structure.team.eventsStat" value={team.plannedEventCount} />
					<Stat label="structure.team.staffStat" value={team.staffCount} />
					<Stat label="structure.team.requirementsStat" value={team.requirementCount} />
				</section>

				<SchedulingUnit onChange={actions?.onSetSchedulingUnit} unit={team.schedulingUnit} />

				<Card>
					<CardHeader>
						<CardTitle className="font-serif text-2xl">
							<Localized str="structure.team.members" />
						</CardTitle>
					</CardHeader>
					<CardContent>
						{team.members.length === 0 ? (
							<p className="text-sm text-muted-foreground">
								<Localized str="structure.team.noMembers" />
							</p>
						) : (
							<ul className="flex flex-col divide-y">
								{team.members.map((member) => (
									<li
										className="flex items-center justify-between gap-3 py-3"
										key={member.teamMembershipId}
									>
										<span className="flex items-center gap-3">
											<Avatar>
												{member.avatarUrl && <AvatarImage alt="" src={member.avatarUrl} />}
												<AvatarFallback>
													<ComputedText value={member.name.slice(0, 1)} />
												</AvatarFallback>
											</Avatar>
											<span className="font-medium">
												<ComputedText value={member.name} />
											</span>
										</span>
										{member.requirementsUnmet > 0 && (
											<Badge variant="outline">
												<Localized
													pluralize
													str="structure.team.requirementsOpen"
													values={{ count: member.requirementsUnmet }}
												/>
											</Badge>
										)}
									</li>
								))}
							</ul>
						)}
					</CardContent>
				</Card>
			</main>
		</LocalizationScope>
	)
}
