import { useState } from "react"
import { Check, X } from "lucide-react"
import { toast } from "sonner"

import type { VolunteerRequestWithActions } from "@/api/client"
import { DateTimeDisplay } from "@/components/date-time-display"
import { DatedCard } from "@/components/dated-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { datePartInTimeZone } from "@/lib/date-time"
import {
	ComputedText,
	Localized,
	LocalizationScope,
	useSimpleLocalizedString,
} from "@/localization"
import { groupInvitations } from "./group-invitations"
import { ShiftSessions } from "./shift-sessions"
import type { RequestInboxProps } from "./types"

export const RequestInbox = ({ requests }: RequestInboxProps) => {
	const [respondedRequestIds, setRespondedRequestIds] = useState<string[]>([])
	const requestResponseFailed = useSimpleLocalizedString("volunteers.requestResponseFailed")
	const pendingRequests = requests.filter((request) => !respondedRequestIds.includes(request.id))
	const respond = async (request: VolunteerRequestWithActions, response: "accept" | "decline") => {
		setRespondedRequestIds((ids) => [...ids, request.id])
		try {
			await request[response]()
		} catch {
			setRespondedRequestIds((ids) => ids.filter((id) => id !== request.id))
			toast.error(requestResponseFailed)
		}
	}

	if (pendingRequests.length === 0) {
		return (
			<LocalizationScope name="volunteers.empty-request-inbox">
				<Localized asChild str="volunteers.noRequestsWaiting">
					<p className="m-0 text-sm text-muted-foreground" />
				</Localized>
			</LocalizationScope>
		)
	}

	return (
		<div className="grid gap-4">
			{groupInvitations(pendingRequests).map((invitation) => {
				// Answering any one request of an invitation answers all of them.
				const [request] = invitation
				const callTime = request.callTime ?? request.eventStartsAt
				const callTimeIsOnEventDate =
					datePartInTimeZone(new Date(callTime), request.timeZone) ===
					datePartInTimeZone(new Date(request.eventStartsAt), request.timeZone)

				return (
					<LocalizationScope key={request.id} name="volunteers.request-card">
						<DatedCard
							className="porphyra-card"
							dateTime={request.eventStartsAt}
							timeZone={request.timeZone}
						>
							<CardHeader className="flex flex-row items-start justify-between gap-4 pt-6 max-md:flex-col">
								<div>
									<CardTitle>
										<ComputedText value={request.eventTitle} />
									</CardTitle>
									<CardDescription>
										{request.campusName === null ? (
											<ComputedText value={request.churchName} />
										) : (
											<Localized
												str="volunteers.requestLocation"
												values={{
													churchName: request.churchName,
													campusName: request.campusName,
												}}
											/>
										)}
									</CardDescription>
								</div>
								<Badge
									className="items-start gap-1 bg-accent/20 text-accent-foreground hover:bg-accent/20"
									variant="secondary"
								>
									<span>
										<Localized str="volunteers.callTimeLabel" />{" "}
									</span>
									<DateTimeDisplay
										event={{ startsAt: request.eventStartsAt, timeZone: request.timeZone }}
										includeDate={!callTimeIsOnEventDate}
										value={request.callTime}
									/>
								</Badge>
							</CardHeader>
							<CardContent className="flex flex-wrap items-center justify-between gap-4 pt-4 pb-6">
								<div className="text-base font-medium">
									{request.roleName === null ? (
										<Localized str="volunteers.volunteerRequest" />
									) : (
										<ComputedText
											value={`${request.roleEmoji ?? ""} ${[request.roleName, ...(request.secondaryRoleNames ?? [])].join(" + ")}`.trim()}
										/>
									)}
								</div>
								{invitation.length > 1 && <ShiftSessions requests={invitation} />}
								{!!request.alsoOnSessionNames?.length && (
									<p className="w-full text-sm text-muted-foreground">
										<LocalizationScope name="volunteers.request-also-on">
											<Localized
												str="shifts.declineAlsoDrops"
												values={{ sessions: request.alsoOnSessionNames.join(", ") }}
											/>
										</LocalizationScope>
									</p>
								)}
								<div className="flex gap-2">
									<Button
										disabled={respondedRequestIds.includes(request.id)}
										onClick={() => respond(request, "decline")}
										size="sm"
										variant="outline"
									>
										<X data-icon="inline-start" />
										<LocalizationScope name="volunteers.request-decline">
											<Localized str="volunteers.decline" />
										</LocalizationScope>
									</Button>
									<Button
										disabled={respondedRequestIds.includes(request.id)}
										onClick={() => respond(request, "accept")}
										size="sm"
									>
										<Check data-icon="inline-start" />
										<LocalizationScope name="volunteers.request-accept">
											<Localized str="volunteers.accept" />
										</LocalizationScope>
									</Button>
								</div>
							</CardContent>
						</DatedCard>
					</LocalizationScope>
				)
			})}
		</div>
	)
}
