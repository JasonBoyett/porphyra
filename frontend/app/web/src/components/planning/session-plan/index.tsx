import { useState } from "react"
import { EllipsisIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
	ComputedText,
	LocalizationScope,
	useSimpleLocalizedString,
	useTranslation,
} from "@/localization"
import { BackButton } from "../back-button"
import { AddTeamToSession } from "../event-sessions/add-team-to-session"
import { PendingNotice } from "../event-sessions/pending-notice"
import { SessionDialogs } from "../event-sessions/session-dialogs"
import { SessionMenu } from "../event-sessions/session-menu"
import { sessionDay, sessionTime } from "../event-sessions/session-times"
import type { OpenSessionDialog } from "../event-sessions/types"
import { TeamRosters } from "../team-rosters"
import type { SessionPlanProps } from "./types"

/** One session of a larger event, with its teams. */
export function SessionPlan({ session, onBack, ...rosters }: SessionPlanProps) {
	const { event, sessions } = rosters
	const { activeLocale } = useTranslation()
	const [dialog, setDialog] = useState<OpenSessionDialog | null>(null)
	const time = sessionTime(session, event, activeLocale)
	const options = useSimpleLocalizedString("sessions.options", {
		session: `${session.name}, ${time}`,
	})
	const canChange = sessions.onSave && sessions.onClone && sessions.onDelete

	return (
		<LocalizationScope name="planning.session">
			<main className="mx-auto flex max-w-310 flex-col gap-8 px-6 pt-10 pb-16 max-md:px-4">
				<header className="flex flex-col items-start gap-3">
					<BackButton label={event.title} onClick={onBack} />
					<div className="flex w-full flex-wrap items-center justify-between gap-4">
						<div className="flex flex-col gap-1">
							<div className="flex items-center gap-2">
								<h1 className="font-serif text-4xl font-bold">
									<ComputedText value={session.name} />
								</h1>
								{canChange && (
									<DropdownMenu>
										<DropdownMenuTrigger asChild>
											<Button aria-label={options} className="size-11" size="icon" variant="ghost">
												<EllipsisIcon aria-hidden="true" />
											</Button>
										</DropdownMenuTrigger>
										<DropdownMenuContent align="end">
											<SessionMenu
												event={event}
												kind="dropdown"
												menu={(kind, item) => setDialog({ kind, session: item })}
												session={session}
											/>
										</DropdownMenuContent>
									</DropdownMenu>
								)}
							</div>
							<p className="font-semibold text-muted-foreground">
								<ComputedText value={`${sessionDay(session, event, activeLocale)}, ${time}`} />
							</p>
						</div>
						<AddTeamToSession
							event={event}
							onAddTeam={sessions.onAddTeam}
							onCopyTeams={sessions.onCopyTeams}
							session={session}
							teamOptions={sessions.teamOptions}
						/>
					</div>
				</header>
				<PendingNotice onConfirm={sessions.onConfirm} session={session} />
				<TeamRosters {...rosters} />
				<SessionDialogs
					dialog={dialog}
					event={event}
					onClone={sessions.onClone}
					onClose={() => setDialog(null)}
					onDelete={sessions.onDelete}
					onSave={sessions.onSave}
				/>
			</main>
		</LocalizationScope>
	)
}
