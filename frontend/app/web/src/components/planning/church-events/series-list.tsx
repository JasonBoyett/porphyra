import { Link } from "@tanstack/react-router"
import { RepeatIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { calendarRule } from "@/lib/recurrence"
import { ComputedText, Localized } from "@/localization"
import { AudienceBadge } from "../audience-badge"
import type { SeriesListProps } from "./types"
import { UrgencyBadge } from "../series-reminders/urgency-badge"

export function SeriesList({ church, series, onEdit }: SeriesListProps) {
	if (!series.length)
		return (
			<p>
				<Localized str="series.empty" />
			</p>
		)
	return (
		<ul className="divide-y">
			{series.map((item) => {
				const campus = church.campuses.find((c) => c.id === item.campusId)
				return (
					<li key={item.id} className="flex flex-wrap items-center gap-4 py-5">
						<RepeatIcon className="text-primary" aria-hidden="true" />
						<div className="flex min-w-0 flex-1 flex-col gap-1">
							<h2 className="font-serif text-xl font-bold">
								<Link
									className="underline-offset-4 hover:underline"
									to="/app/planning/$churchId/events/series/$seriesId"
									params={{ churchId: church.id, seriesId: item.id }}
								>
									<ComputedText value={item.title} />
								</Link>
							</h2>
							<p>
								<ComputedText
									value={`${campus?.name} · ${item.startsAt.slice(0, 5)} · ${calendarRule(item).toText()}`}
								/>
							</p>
							<div className="flex flex-wrap gap-2">
								<UrgencyBadge series={item} />
								<AudienceBadge series={item} />
								{!item.isActive && (
									<Badge variant="outline">
										<Localized str="series.paused" />
									</Badge>
								)}
								{church.ministries
									.flatMap((m) => m.teams)
									.filter((team) => item.teams.some((t) => t.teamId === team.id))
									.map((team) => (
										<Badge variant="secondary" key={team.id}>
											<ComputedText value={team.name} />
										</Badge>
									))}
							</div>
						</div>
						<Button variant="outline" onClick={() => onEdit({ series: item })}>
							<Localized str="series.edit" />
						</Button>
					</li>
				)
			})}
		</ul>
	)
}
