import { Link } from "@tanstack/react-router"
import { BellRingIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ComputedText, Localized, useTranslation } from "@/localization"
import type { SeriesRemindersProps } from "./types"
import { UrgencyBadge } from "./urgency-badge"

export function SeriesReminders({ church, series, onPlan }: SeriesRemindersProps) {
	const { activeLocale } = useTranslation()
	const due = series
		.filter((item) => item.urgency && item.upcoming.length)
		.sort((a, b) => {
			if (a.urgency !== b.urgency) return a.urgency === "severe" ? -1 : 1
			return Date.parse(a.upcoming[0]) - Date.parse(b.upcoming[0])
		})
	if (!due.length) return null

	return (
		<Alert className="border-primary/40 bg-primary/5">
			<BellRingIcon aria-hidden="true" className="text-primary" />
			<AlertTitle className="line-clamp-none font-semibold">
				<Localized str="series.reminderTitle" />
			</AlertTitle>
			<AlertDescription>
				<ul className="w-full divide-y">
					{due.map((item) => {
						const origin = item.upcoming[0]
						const campus = church.campuses.find((c) => c.id === item.campusId)
						const when = new Intl.DateTimeFormat(activeLocale, {
							weekday: "short",
							month: "short",
							day: "numeric",
							hour: "numeric",
							minute: "2-digit",
							timeZone: item.timeZone,
							timeZoneName: "short",
						}).format(new Date(origin))
						return (
							<li
								key={item.id}
								className="flex flex-wrap items-center justify-between gap-3 py-2 last:pb-0"
							>
								<div className="flex flex-col gap-0.5">
									<span className="flex flex-wrap items-center gap-2 font-medium text-foreground">
										<UrgencyBadge series={item} />
										<ComputedText value={item.title} />
									</span>
									<time dateTime={origin}>
										<ComputedText value={[campus?.name, when].filter(Boolean).join(" · ")} />
									</time>
								</div>
								{onPlan ? (
									<Button size="sm" onClick={() => onPlan(item, origin)}>
										<Localized str="series.planDate" />
									</Button>
								) : (
									<Button asChild size="sm" variant="outline">
										<Link
											to="/app/planning/$churchId/events/series/$seriesId"
											params={{ churchId: church.id, seriesId: item.id }}
										>
											<Localized str="series.view" />
										</Link>
									</Button>
								)}
							</li>
						)
					})}
				</ul>
			</AlertDescription>
		</Alert>
	)
}
