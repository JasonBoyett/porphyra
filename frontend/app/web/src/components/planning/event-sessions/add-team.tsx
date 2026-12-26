import { useState } from "react"
import { Plus } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ComputedText, Localized, useSimpleLocalizedString } from "@/localization"
import type { TeamOption } from "./types"

type AddTeamProps = {
	options: TeamOption[]
	/** The sessions the team will serve, ready to read. */
	sessionNames: string
	onAdd: (option: TeamOption) => Promise<void>
	/** Other sessions to set this one up like, and the teams each would bring. */
	copyOptions: { sessionId: string; label: string; teams: string }[]
	onCopy: (sessionId: string) => Promise<void>
}

export function AddTeam({ options, sessionNames, onAdd, copyOptions, onCopy }: AddTeamProps) {
	const [adding, setAdding] = useState(false)
	const addError = useSimpleLocalizedString("sessions.teamError")
	const groups = [
		{
			label: "teamTemplates.fromTemplate" as const,
			options: options.filter((option) => option.templateId),
		},
		{
			label: "teamTemplates.withoutTemplate" as const,
			options: options.filter((option) => !option.templateId),
		},
	].filter((group) => group.options.length > 0)

	const run = async (change: () => Promise<void>) => {
		setAdding(true)
		try {
			await change()
		} catch {
			toast.error(addError)
		} finally {
			setAdding(false)
		}
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button disabled={adding}>
					<Plus data-icon="inline-start" />
					<Localized str="sessions.addTeam" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="max-w-80">
				<DropdownMenuLabel className="font-normal text-muted-foreground">
					<Localized str="sessions.addTeamTo" values={{ sessions: sessionNames }} />
				</DropdownMenuLabel>
				{copyOptions.length > 0 && (
					<DropdownMenuGroup>
						<DropdownMenuLabel>
							<Localized str="sessions.copyTeams" />
						</DropdownMenuLabel>
						{copyOptions.map((option) => (
							<DropdownMenuItem
								key={option.sessionId}
								onSelect={() => void run(() => onCopy(option.sessionId))}
							>
								<span className="flex flex-col">
									<ComputedText value={option.label} />
									<span className="text-muted-foreground">
										<ComputedText value={option.teams} />
									</span>
								</span>
							</DropdownMenuItem>
						))}
						<DropdownMenuSeparator />
					</DropdownMenuGroup>
				)}
				{groups.map((group) => (
					<DropdownMenuGroup key={group.label}>
						<DropdownMenuLabel>
							<Localized str={group.label} />
						</DropdownMenuLabel>
						{group.options.map((option) => (
							<DropdownMenuItem
								key={option.templateId ?? option.teamId}
								onSelect={() => void run(() => onAdd(option))}
							>
								<ComputedText value={`${option.ministry} · ${option.name}`} />
							</DropdownMenuItem>
						))}
					</DropdownMenuGroup>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
