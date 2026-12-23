import { KeyRound } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Localized, LocalizationScope, useTranslation } from "@/localization"
import type { EventDoorsProps } from "./types"

export function EventDoors({ event }: EventDoorsProps) {
	const { activeLocale } = useTranslation()
	const { buildingOpensAt, publicDoorsAt } = event
	if (!buildingOpensAt && !publicDoorsAt) return null

	const format = new Intl.DateTimeFormat(activeLocale, {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
		timeZone: event.timeZone,
		timeZoneName: "short",
	})
	const opens = buildingOpensAt ? Date.parse(buildingOpensAt) : null
	const needsKey =
		opens !== null &&
		(Date.parse(event.startsAt) < opens ||
			event.sessions?.some((session) => Date.parse(session.startsAt) < opens) ||
			event.ministries.some((ministry) =>
				ministry.teams.some((team) => team.callTime && Date.parse(team.callTime) < opens),
			))

	return (
		<LocalizationScope name="planning.doors">
			<div className="mt-3 flex flex-col gap-2 text-sm text-muted-foreground">
				{buildingOpensAt && (
					<Localized
						str="planning.buildingOpens"
						values={{ time: format.format(new Date(buildingOpensAt)) }}
					/>
				)}
				{publicDoorsAt && (
					<Localized
						str="planning.publicDoors"
						values={{ time: format.format(new Date(publicDoorsAt)) }}
					/>
				)}
				{needsKey && (
					<Alert>
						<KeyRound aria-hidden="true" />
						<AlertDescription>
							<Localized str="planning.keyReminder" />
						</AlertDescription>
					</Alert>
				)}
			</div>
		</LocalizationScope>
	)
}
