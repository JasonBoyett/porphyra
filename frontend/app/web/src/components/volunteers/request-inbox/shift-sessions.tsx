import type { VolunteerRequestWithActions } from "@/api/client"
import { DateTimeDisplay } from "@/components/date-time-display"
import { ComputedText, Localized } from "@/localization"

export function ShiftSessions({ requests }: { requests: VolunteerRequestWithActions[] }) {
	// A crew arrives once a day, for the first of its sessions.
	const dayOf = (request: VolunteerRequestWithActions) =>
		new Intl.DateTimeFormat("en-CA", { timeZone: request.timeZone }).format(
			new Date(request.eventStartsAt),
		)
	const opensDay = (request: VolunteerRequestWithActions, index: number) =>
		requests.findIndex((other) => dayOf(other) === dayOf(request)) === index

	return (
		<div className="flex w-full flex-col gap-1 text-sm">
			<p className="text-muted-foreground">
				<Localized str="shifts.oneAnswer" />
			</p>
			<ul className="flex flex-col gap-1">
				{requests.map((request, index) => (
					<li className="flex flex-wrap gap-x-2" key={request.id}>
						<span className="font-medium">
							<ComputedText value={request.sessionName ?? request.eventTitle} />
						</span>
						<DateTimeDisplay
							event={{ startsAt: request.eventStartsAt, timeZone: request.timeZone }}
							includeDate
							value={request.eventStartsAt}
						/>
						{request.callTime && opensDay(request, index) && (
							<span className="text-muted-foreground">
								<Localized str="volunteers.callTimeLabel" />{" "}
								<DateTimeDisplay
									event={{ startsAt: request.eventStartsAt, timeZone: request.timeZone }}
									includeDate={false}
									value={request.callTime}
								/>
							</span>
						)}
					</li>
				))}
			</ul>
		</div>
	)
}
