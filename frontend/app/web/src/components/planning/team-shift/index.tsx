import { useState } from "react"
import { Pencil } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
	ComputedText,
	Localized,
	LocalizationScope,
	useSimpleLocalizedString,
	useTranslation,
} from "@/localization"
import { BackButton } from "../back-button"
import { partOfDay } from "../event-sessions/layout"
import { sessionLabel } from "../event-sessions/session-times"
import { TeamCard } from "../team-card"
import { crewRosters } from "../team-card/crew-call-times"
import { CrewName } from "./crew-name"
import { CrewSessions } from "./crew-sessions"
import { crewOf, crewsOf, unusedName } from "./crews"
import { LeaveSession } from "./leave-session"
import { RenameCrew } from "./rename-crew"
import type { TeamShiftProps } from "./types"
import { useCrewLabel } from "./use-crew-label"

/** One team's crew: the sessions it serves together, and the people in it. */
export function TeamShift({
	event,
	session,
	team,
	templateName,
	onBack,
	onSchedule,
	onSetShift,
}: TeamShiftProps) {
	const { activeLocale } = useTranslation()
	const [now] = useState(() => Date.now())
	const [isSaving, setIsSaving] = useState(false)
	const [leavingId, setLeavingId] = useState<string | null>(null)
	const [isRenaming, setIsRenaming] = useState(false)
	const newName = useSimpleLocalizedString(`blocks.${partOfDay(session.localStart)}`)
	const saveError = useSimpleLocalizedString("crews.error")
	const crews = crewsOf(event, team.teamId)
	const crew = crewOf(event, team)
	const otherCrews = crews.filter((other) => other.id !== crew?.id)
	const crewLabel = useCrewLabel()
	const leaving = event.sessions?.find((item) => item.id === leavingId)
	const served = team.shiftSessionIds?.length ? team.shiftSessionIds : [session.id]

	const save = async (sessionIds: string[], name: string) => {
		await onSetShift?.({ event_team_id: team.id, sessionIds, name })
	}
	/** The crew's people at a session it would leave to another of the team's crews. */
	const peopleLeaving = (sessionId: string) => {
		const isShared = otherCrews.some((other) => other.sessionIds.includes(sessionId))
		if (!isShared || !served.includes(sessionId)) return 0
		const roster = crewRosters(event, team).find((item) => item.sessionId === sessionId)
		const pending = (roster?.volunteerRequests ?? []).filter((item) => item.status === "pending")
		return (roster?.volunteers.length ?? 0) + pending.length
	}
	const toggle = async (sessionId: string) => {
		const others = served.filter((id) => id !== sessionId)
		setIsSaving(true)
		try {
			await save(
				others.length < served.length ? others : [...served, sessionId],
				crew?.name ?? unusedName(newName, crews),
			)
		} catch {
			toast.error(saveError)
		} finally {
			setIsSaving(false)
		}
	}

	return (
		<LocalizationScope name="planning.team-shift">
			<main className="mx-auto flex max-w-310 flex-col gap-8 px-6 pt-10 pb-16 max-md:px-4">
				<header className="flex flex-col items-start gap-3">
					<BackButton label={sessionLabel(session, event, activeLocale)} onClick={onBack} />
					<h1 className="font-serif text-4xl font-bold">
						<ComputedText value={team.name} />
					</h1>
					{crew && (
						<div className="flex items-center gap-1 text-muted-foreground">
							<p className="text-sm font-medium">
								<CrewName crew={crew.name} team={team.name} />
							</p>
							{onSetShift && (
								<Button onClick={() => setIsRenaming(true)} size="icon" variant="ghost">
									<Pencil aria-hidden="true" />
									<span className="sr-only">
										<Localized str="blocks.rename" values={{ block: crew.name }} />
									</span>
								</Button>
							)}
						</div>
					)}
				</header>

				<div className="grid items-start gap-6 md:grid-cols-[2fr_3fr]">
					<section
						aria-busy={isSaving}
						className="flex flex-col gap-4 rounded-xl border bg-card p-5"
					>
						<div className="flex flex-col gap-1">
							<h2 className="text-lg font-semibold">
								<Localized str="crews.serves" />
							</h2>
							<p className="text-sm text-muted-foreground">
								<Localized str="crews.servesHelp" />
							</p>
						</div>
						<CrewSessions
							crew={{ sessionIds: served }}
							isLocked={(item) => !onSetShift || isSaving || Date.parse(item.startsAt) <= now}
							onToggle={(sessionId) => {
								if (peopleLeaving(sessionId) > 0) setLeavingId(sessionId)
								else void toggle(sessionId)
							}}
							openSessionId={session.id}
							otherCrews={otherCrews}
							plan={event}
							teamName={team.name}
						/>
					</section>
					<TeamCard event={event} onSchedule={onSchedule} team={team} templateName={templateName} />
				</div>

				{leaving && crew && (
					<LeaveSession
						crew={crewLabel(crew.name, team.name)}
						onClose={() => setLeavingId(null)}
						onLeave={() => {
							setLeavingId(null)
							void toggle(leaving.id)
						}}
						people={peopleLeaving(leaving.id)}
						session={sessionLabel(leaving, event, activeLocale)}
					/>
				)}
				{isRenaming && crew && (
					<RenameCrew
						crew={crew}
						onClose={() => setIsRenaming(false)}
						onRename={(name) => save(served, name)}
					/>
				)}
			</main>
		</LocalizationScope>
	)
}
