import { ChevronRight } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { ComputedText, Localized, useTranslation } from "@/localization"
import { byStart } from "../event-sessions/layout"
import { listOf, sessionLabel } from "../event-sessions/session-times"
import { TeamArrival } from "../team-card/team-arrival"
import { teamStatus } from "../team-card/team-status"
import { CrewName } from "../team-shift/crew-name"
import { crewOf } from "../team-shift/crews"
import type { CrewCardProps } from "./types"

/** A team whose crew serves several sessions, in brief. Its shift has its own screen. */
export function CrewCard({ event, team, onOpen }: CrewCardProps) {
	const { activeLocale } = useTranslation()
	const status = teamStatus(team)
	const crew = crewOf(event, team)
	const covered = (event.sessions ?? [])
		.filter((item) => team.shiftSessionIds?.includes(item.id))
		.sort(byStart)
	const name = covered.find((item) => item.id === team.sessionId)?.name

	return (
		<Card className="porphyra-card gap-4 py-5">
			<CardHeader className="flex flex-row items-start justify-between gap-4 px-5">
				<div>
					<h3 className="text-lg font-semibold">
						<ComputedText value={team.name} />
					</h3>
					{crew && (
						<p className="text-sm font-medium text-muted-foreground">
							<CrewName crew={crew.name} team={team.name} />
						</p>
					)}
					<TeamArrival event={event} team={team} />
				</div>
				<Badge className={status.className} variant="secondary">
					<Localized str={status.statusKey} />
				</Badge>
			</CardHeader>
			<CardContent className="flex flex-col items-start gap-4 px-5">
				<p className="text-sm text-muted-foreground">
					<Localized
						str="shifts.invitationCovers"
						values={{
							sessions: listOf(
								covered.map((item) => sessionLabel(item, event, activeLocale, name)),
								activeLocale,
							),
						}}
					/>
				</p>
				<Button onClick={onOpen} variant="outline">
					<Localized
						str="crews.open"
						values={{ filled: status.required - status.open, total: status.required }}
					/>
					<ChevronRight aria-hidden="true" className="rtl:rotate-180" data-icon="inline-end" />
				</Button>
			</CardContent>
		</Card>
	)
}
