import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
	ComputedText,
	Localized,
	LocalizationScope,
	useSimpleLocalizedString,
	useTranslation,
} from "@/localization"
import { SessionEditor } from "./session-editor"
import type { EventSessionsProps } from "./types"

export function EventSessions({
	event,
	selected,
	onSelect,
	onSave,
	availableTeams,
	onAddTeam,
}: EventSessionsProps) {
	const [editor, setEditor] = useState<"add" | "edit" | null>(null)
	const [addingTeam, setAddingTeam] = useState(false)
	const { activeLocale } = useTranslation()
	const title = useSimpleLocalizedString("sessions.title")
	const teamError = useSimpleLocalizedString("sessions.teamError")
	const sessions = [...(event.sessions ?? [])].sort(
		(a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
	)
	if (!selected || (sessions.length < 2 && !onSave && !onAddTeam)) return null

	const format = new Intl.DateTimeFormat(activeLocale, {
		weekday: "short",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
		timeZone: event.timeZone,
		timeZoneName: "short",
	})
	return (
		<LocalizationScope name="planning.sessions">
			<section aria-label={title} className="mb-6 flex flex-col gap-3">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h2 className="font-serif text-xl">
						<Localized str="sessions.title" />
					</h2>
					<div className="flex flex-wrap gap-2">
						{onSave && (
							<>
								<Button variant="ghost" size="sm" onClick={() => setEditor("edit")}>
									<Pencil data-icon="inline-start" />
									<Localized str="sessions.edit" />
								</Button>
								<Button variant="outline" size="sm" onClick={() => setEditor("add")}>
									<Plus data-icon="inline-start" />
									<Localized str="sessions.add" />
								</Button>
							</>
						)}
						{onAddTeam && !!availableTeams?.length && (
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button size="sm" disabled={addingTeam}>
										<Plus data-icon="inline-start" />
										<Localized str="sessions.addTeam" />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuGroup>
										{availableTeams.map((team) => (
											<DropdownMenuItem
												key={team.id}
												onSelect={async () => {
													setAddingTeam(true)
													try {
														await onAddTeam(team)
													} catch {
														toast.error(teamError)
													} finally {
														setAddingTeam(false)
													}
												}}
											>
												<ComputedText value={`${team.ministry} · ${team.name}`} />
											</DropdownMenuItem>
										))}
									</DropdownMenuGroup>
								</DropdownMenuContent>
							</DropdownMenu>
						)}
					</div>
				</div>
				<ToggleGroup
					type="single"
					variant="outline"
					spacing={2}
					className="w-full flex-wrap justify-start"
					aria-label={title}
					value={selected.id}
					onValueChange={(id) => id && onSelect(id)}
				>
					{sessions.map((session) => (
						<ToggleGroupItem
							key={session.id}
							value={session.id}
							className="h-auto max-w-full flex-col items-start gap-1 py-3 text-start whitespace-normal data-[state=on]:border-primary data-[state=on]:bg-primary/5"
						>
							<span className="flex max-w-full flex-wrap items-center gap-2 wrap-anywhere">
								<ComputedText value={session.name} />
								<Badge variant="outline">
									<Localized str={session.isPublic ? "sessions.public" : "sessions.internal"} />
								</Badge>
							</span>
							<time className="text-xs text-muted-foreground" dateTime={session.startsAt}>
								<ComputedText
									value={
										session.endsAt
											? format.formatRange(new Date(session.startsAt), new Date(session.endsAt))
											: format.format(new Date(session.startsAt))
									}
								/>
							</time>
						</ToggleGroupItem>
					))}
				</ToggleGroup>
				{editor && onSave && (
					<SessionEditor
						event={event}
						session={editor === "edit" ? selected : undefined}
						onSave={onSave}
						onClose={() => setEditor(null)}
					/>
				)}
			</section>
		</LocalizationScope>
	)
}
