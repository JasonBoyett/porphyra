import { useState } from "react"
import { Pencil, Plus } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { DeleteSession } from "./delete-session"
import { pendingState } from "./pending"
import { SessionEditor } from "./session-editor"
import { ShiftsDialog } from "./shifts-dialog"
import type { EventSessionsProps } from "./types"

export function EventSessions({
	event,
	selected,
	onSelect,
	onSave,
	onConfirm,
	onDelete,
	onDetach,
	onSaveShifts,
	availableTeams,
	onAddTeam,
}: EventSessionsProps) {
	const [editor, setEditor] = useState<"add" | "edit" | null>(null)
	const [editingShifts, setEditingShifts] = useState(false)
	const [addingTeam, setAddingTeam] = useState(false)
	const [changing, setChanging] = useState(false)
	const [now] = useState(() => Date.now())
	const { activeLocale } = useTranslation()
	const title = useSimpleLocalizedString("sessions.title")
	const teamError = useSimpleLocalizedString("sessions.teamError")
	const changeError = useSimpleLocalizedString("sessions.changeError")
	const sessions = [...(event.sessions ?? [])].sort(
		(a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
	)
	if (!selected || (sessions.length < 2 && !onSave && !onAddTeam)) return null

	const selectedState = pendingState(selected, now)
	const change = async (action: () => Promise<void>) => {
		setChanging(true)
		try {
			await action()
		} catch {
			toast.error(changeError)
		} finally {
			setChanging(false)
		}
	}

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
						{onSaveShifts && sessions.length > 1 && (
							<Button variant="ghost" size="sm" onClick={() => setEditingShifts(true)}>
								<Localized str="shifts.title" />
							</Button>
						)}
						{onDelete && !selected.isPrimary && Date.parse(selected.startsAt) > now && (
							<DeleteSession key={selected.id} session={selected} onDelete={onDelete} />
						)}
						{onDetach && event.sessionTemplateId && (
							<Button
								variant="ghost"
								size="sm"
								disabled={changing}
								onClick={() => void change(onDetach)}
							>
								<Localized str="sessions.detach" />
							</Button>
						)}
						{onAddTeam && selectedState !== "lapsed" && !!availableTeams?.length && (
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
							className={cn(
								"h-auto max-w-full flex-col items-start gap-1 py-3 text-start whitespace-normal data-[state=on]:border-primary data-[state=on]:bg-primary/5",
								session.isPending && "border-dashed text-muted-foreground",
							)}
						>
							<span className="flex max-w-full flex-wrap items-center gap-2 wrap-anywhere">
								<ComputedText value={session.name} />
								<Badge variant="outline">
									<Localized str={session.isPublic ? "sessions.public" : "sessions.internal"} />
								</Badge>
								{session.isPending && (
									<Badge variant="secondary">
										<Localized
											str={
												pendingState(session, now) === "lapsed"
													? "sessions.lapsed"
													: "sessions.pending"
											}
										/>
									</Badge>
								)}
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
				{selectedState && (
					<Alert>
						<AlertTitle>
							<ComputedText value={selected.name} />
						</AlertTitle>
						<AlertDescription className="flex flex-col items-start gap-3">
							<p>
								<Localized
									str={
										selectedState === "lapsed"
											? "sessions.lapsedHelp"
											: selectedState === "soon"
												? "sessions.pendingSoon"
												: "sessions.pendingHelp"
									}
								/>
							</p>
							{onConfirm && selectedState !== "lapsed" && (
								<Button
									size="sm"
									disabled={changing}
									onClick={() => void change(() => onConfirm(selected.id))}
								>
									<Localized str="sessions.confirm" />
								</Button>
							)}
						</AlertDescription>
					</Alert>
				)}
				{editingShifts && onSaveShifts && (
					<ShiftsDialog
						event={event}
						onClose={() => setEditingShifts(false)}
						onSave={onSaveShifts}
					/>
				)}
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
