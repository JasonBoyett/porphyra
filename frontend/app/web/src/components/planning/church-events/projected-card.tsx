import { Link } from "@tanstack/react-router"
import { RepeatIcon } from "lucide-react"
import { DatedCard } from "@/components/dated-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { ComputedText, Localized, useTranslation } from "@/localization"
import { AudienceBadge } from "../audience-badge"
import type { ProjectedCardProps } from "./types"
import { UrgencyBadge } from "../series-reminders/urgency-badge"

export function ProjectedCard({
	churchId,
	series,
	date,
	campusName,
	onSelect,
}: ProjectedCardProps) {
	const { activeLocale } = useTranslation()
	const startsAt = new Intl.DateTimeFormat(activeLocale, {
		weekday: "long",
		day: "numeric",
		month: "long",
		hour: "numeric",
		minute: "2-digit",
		timeZone: series.timeZone,
		timeZoneName: "short",
	}).format(new Date(date))
	return (
		<DatedCard dateTime={date} timeZone={series.timeZone} className="border-dashed">
			<CardHeader className="flex flex-wrap items-center justify-between gap-4 py-5">
				<div className="flex flex-col gap-2">
					<div className="flex flex-wrap gap-2">
						{date === series.upcoming[0] && <UrgencyBadge series={series} />}
						<AudienceBadge series={series} />
						<Badge asChild variant="outline">
							<Link
								to="/app/planning/$churchId/events/series/$seriesId"
								params={{ churchId, seriesId: series.id }}
							>
								<RepeatIcon aria-hidden="true" />
								<Localized str="series.inherited" />
								<span className="sr-only">
									<ComputedText value={` ${series.title} · ${campusName}`} />
								</span>
							</Link>
						</Badge>
					</div>
					<CardTitle className="font-serif text-xl">
						<ComputedText value={series.title} />
					</CardTitle>
					<CardDescription>
						<ComputedText value={`${startsAt} · ${campusName}`} />
					</CardDescription>
				</div>
				<Button variant="outline" onClick={onSelect}>
					<Localized str="series.customize" />
				</Button>
			</CardHeader>
		</DatedCard>
	)
}
