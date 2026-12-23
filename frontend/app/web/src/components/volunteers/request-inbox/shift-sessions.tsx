import type { VolunteerRequestWithActions } from "@/api/client"
import { DateTimeDisplay } from "@/components/date-time-display"
import { ComputedText, Localized } from "@/localization"

export function ShiftSessions({ requests }: { requests: VolunteerRequestWithActions[] }) {
	return (
		<div className="flex w-full flex-col gap-1 text-sm">
			<p className="text-muted-foreground">
				<Localized str="shifts.oneAnswer" />
			</p>
			<ul className="flex flex-col gap-1">
				{requests.map((request) => (
					<li className="flex flex-wrap gap-x-2" key={request.id}>
						<span className="font-medium">
							<ComputedText value={request.sessionName ?? request.eventTitle} />
						</span>
						<DateTimeDisplay
							event={{ startsAt: request.eventStartsAt, timeZone: request.timeZone }}
							includeDate
							value={request.eventStartsAt}
						/>
					</li>
				))}
			</ul>
		</div>
	)
}
