import { useState } from "react"
import { DoorOpen, KeyRound } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
	Localized,
	LocalizationScope,
	useSimpleLocalizedString,
	useTranslation,
} from "@/localization"
import type { EventDoorsProps } from "./types"

export function EventDoors({ event, onAcknowledge }: EventDoorsProps) {
	const { activeLocale } = useTranslation()
	const [saving, setSaving] = useState(false)
	const acknowledgeError = useSimpleLocalizedString("doors.acknowledgeError")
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
				{event.doorsMoved && (
					<Alert>
						<DoorOpen aria-hidden="true" />
						<AlertDescription className="flex flex-col items-start gap-2">
							<p>
								<Localized str="doors.moved" />
							</p>
							{onAcknowledge && (
								<Button
									disabled={saving}
									onClick={async () => {
										setSaving(true)
										try {
											await onAcknowledge()
										} catch {
											toast.error(acknowledgeError)
										} finally {
											setSaving(false)
										}
									}}
									size="sm"
									variant="outline"
								>
									<Localized str="doors.acknowledge" />
								</Button>
							)}
						</AlertDescription>
					</Alert>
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
