import { teamStart } from "../event-sessions/team-start"
import { useState } from "react"
import { toast } from "sonner"

import type { PlannedVolunteer } from "@/api/client"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { ComputedText, Localized, LocalizationScope } from "@/localization"
import type { SchedulingDialogProps } from "./types"

const formatTime = (value: string, timeZone: string) =>
	new Intl.DateTimeFormat(undefined, {
		hour: "numeric",
		minute: "2-digit",
		timeZone,
	}).format(new Date(value))

const initials = (name: string) =>
	name
		.split(" ")
		.map((part) => part[0])
		.join("")
		.slice(0, 2)
		.toUpperCase()

export const SchedulingDialog = (props: SchedulingDialogProps) => {
	const [error, setError] = useState<string | null>(null)
	const [sendingVolunteerId, setSendingVolunteerId] = useState<string | null>(null)
	const team = props.team
	const roleName = props.roleName
	const role = team.roles[roleName]
	if (role === undefined) return null

	const isFull = role.scheduledUsers.length >= role.count
	const session = props.event.sessions?.find((item) =>
		team.sessionId ? item.id === team.sessionId : item.isPrimary,
	)
	const sendRequest = async (volunteer: PlannedVolunteer) => {
		setError(null)
		setSendingVolunteerId(volunteer.teamMembershipId)
		const request = {
			confirmConflict: false,
			confirmWarnings: false,
			roleEmoji: role.emoji,
			roleName,
			teamMembershipId: volunteer.teamMembershipId,
		}
		try {
			if (props.replacementRequestId === undefined) await team.assignVolunteer(request)
			else {
				await team.createVolunteerReplacement({
					...request,
					request_id: props.replacementRequestId,
				})
			}
			toast.success(`Request sent to ${volunteer.name} for ${roleName}.`)
			props.onClose()
		} catch {
			setSendingVolunteerId(null)
			setError("This role is no longer available. The schedule has been refreshed.")
		}
	}

	return (
		<Dialog onOpenChange={(isOpen) => !isOpen && props.onClose()} open>
			<DialogContent className="porphyra-card max-w-md">
				<DialogHeader>
					<p className="porphyra-eyebrow">
						<Localized str="planning.scheduleVolunteer" />
					</p>
					<DialogTitle className="font-serif text-3xl">
						<ComputedText value={props.team.name} />
					</DialogTitle>
					<DialogDescription>
						<ComputedText value={props.ministry ?? ""} /> ·{" "}
						{props.team.callTime === null ? (
							<LocalizationScope name="planning.scheduling-dialog-event-start-time">
								<Localized
									str={
										(props.event.sessions?.length ?? 0) > 1
											? "sessions.startsAt"
											: "planning.eventStartsAt"
									}
									values={{
										time: formatTime(teamStart(props.event, props.team), props.event.timeZone),
									}}
								/>
							</LocalizationScope>
						) : (
							<ComputedText value={formatTime(props.team.callTime, props.event.timeZone)} />
						)}
					</DialogDescription>
				</DialogHeader>

				<div className="flex flex-wrap items-center gap-2">
					<Badge variant="secondary">
						<Localized str="planning.role" />:{" "}
						<ComputedText
							value={`${role.emoji ?? "✨"} ${props.roleName} (${role.scheduledUsers.length}/${role.count})`}
						/>
					</Badge>
				</div>
				<p className="text-sm text-muted-foreground">
					<Localized str="planning.chooseVolunteer" values={{ role: roleName }} />
				</p>

				{session?.isPending && (
					<Alert>
						<AlertDescription>
							<LocalizationScope name="planning.scheduling-dialog-confirms-session">
								<Localized
									str="sessions.alsoConfirms"
									values={{ time: formatTime(session.startsAt, props.event.timeZone) }}
								/>
							</LocalizationScope>
						</AlertDescription>
					</Alert>
				)}

				{error !== null && (
					<Alert variant="destructive">
						<AlertTitle>
							<Localized str="planning.unableToSendRequest" />
						</AlertTitle>
						<AlertDescription>
							<ComputedText value={error} />
						</AlertDescription>
					</Alert>
				)}

				{isFull ? (
					<Alert>
						<AlertTitle>
							<Localized str="planning.roleFilled" />
						</AlertTitle>
						<AlertDescription>
							<Localized str="planning.roleFilledDescription" />
						</AlertDescription>
					</Alert>
				) : props.team.eligibleVolunteers.length > 0 ? (
					<div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
						{props.team.eligibleVolunteers.map((volunteer) => (
							<VolunteerChoice
								isSending={sendingVolunteerId === volunteer.teamMembershipId}
								key={volunteer.teamMembershipId}
								onClick={() => sendRequest(volunteer)}
								volunteer={volunteer}
							/>
						))}
					</div>
				) : (
					<Alert>
						<AlertTitle>
							<Localized str="planning.noAvailableVolunteers" />
						</AlertTitle>
						<AlertDescription>
							<Localized
								str="planning.noAvailableVolunteersDescription"
								values={{ role: roleName }}
							/>
						</AlertDescription>
					</Alert>
				)}

				<DialogFooter>
					<Button disabled={sendingVolunteerId !== null} onClick={props.onClose} variant="ghost">
						<Localized str="common.close" />
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}

const VolunteerChoice = (props: {
	isSending: boolean
	onClick: () => void
	volunteer: PlannedVolunteer
}) => (
	<Button
		aria-label={`Send ${props.volunteer.name} a request`}
		className="h-auto justify-start whitespace-normal border-border bg-card p-3 text-start text-foreground hover:border-primary hover:bg-card"
		disabled={props.isSending}
		onClick={props.onClick}
		variant="outline"
	>
		<Avatar size="lg">
			<AvatarImage alt="" src={props.volunteer.avatarUrl} />
			<AvatarFallback>
				<ComputedText value={initials(props.volunteer.name)} />
			</AvatarFallback>
		</Avatar>
		<span className="grid min-w-0 gap-0.5">
			<strong>
				{props.isSending ? (
					<Localized str="planning.sendingRequest" />
				) : (
					<ComputedText value={props.volunteer.name} />
				)}
			</strong>
			<span className="truncate text-xs font-normal text-muted-foreground">
				<ComputedText value={props.volunteer.email} />
			</span>
		</span>
	</Button>
)
