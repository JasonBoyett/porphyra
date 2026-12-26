import { teamStart } from "../event-sessions/team-start"
import { arrivalRoster, crewRosters } from "../team-card/crew-call-times"
import { Plus, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { EmojiPicker, EmojiPickerContent, EmojiPickerSearch } from "@/components/ui/emoji-picker"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { datePartInTimeZone, timePartInTimeZone } from "@/lib/date-time"
import { ComputedText, Localized } from "@/localization"
import type { EditTeamDialogProps } from "./types"

type RoleDraft = {
	count: number
	emoji: string
	id: string
	name: string
	originalName: string | null
}
type VolunteerAction = { assignmentId: string; action: "drop" | "reassign"; roleName: string }

const createRoleDraft = (role: Omit<RoleDraft, "id">): RoleDraft => ({
	...role,
	id: crypto.randomUUID(),
})

const createInitialDraft = (props: EditTeamDialogProps) => {
	const timeZone = props.event.timeZone
	// A crew arrives once a day, for the first session it serves.
	const arriving = arrivalRoster(props.event, props.team)
	const startsAt = teamStart(props.event, arriving)
	const serviceDate = datePartInTimeZone(new Date(startsAt), timeZone)
	const callDate =
		arriving.callTime === null
			? serviceDate
			: datePartInTimeZone(new Date(arriving.callTime), timeZone)

	return {
		arrivalMode: arriving.callTime === null ? ("event-start" as const) : ("call-time" as const),
		callDate,
		callTime: timePartInTimeZone(arriving.callTime ?? startsAt, timeZone),
		serviceDate,
		roles: Object.entries(props.team.roles).map(([name, role]) =>
			createRoleDraft({
				count: role.count,
				emoji: role.emoji ?? "",
				name,
				originalName: name,
			}),
		),
		usesDifferentCallDate: callDate !== serviceDate,
	}
}

export const EditTeamDialog = (props: EditTeamDialogProps) => {
	const [initialDraft] = useState(() => createInitialDraft(props))
	const [arrivalMode, setArrivalMode] = useState<"call-time" | "event-start">(
		initialDraft.arrivalMode,
	)
	const [callTime, setCallTime] = useState(initialDraft.callTime)
	const [callDate, setCallDate] = useState(initialDraft.callDate)
	const [usesDifferentCallDate, setUsesDifferentCallDate] = useState(
		initialDraft.usesDifferentCallDate,
	)
	const [callTimeChanged, setCallTimeChanged] = useState(false)
	const [roles, setRoles] = useState<RoleDraft[]>(initialDraft.roles)
	const [isConfirming, setIsConfirming] = useState(false)
	const [isSaving, setIsSaving] = useState(false)
	const [actions, setActions] = useState<VolunteerAction[]>([])
	const [emojiPickerRoleId, setEmojiPickerRoleId] = useState<string | null>(null)

	const roleNames = useMemo(() => roles.map((role) => role.name.trim()).filter(Boolean), [roles])
	const rolesAreValid =
		roleNames.length === roles.length &&
		new Set(roleNames).size === roleNames.length &&
		roles.every((role) => role.count >= 1)
	const isShared = (props.team.shiftSessionIds?.length ?? 0) > 1
	const arriving = arrivalRoster(props.event, props.team)
	const removedRoles = Object.keys(props.team.roles).filter((name) => !roleNames.includes(name))
	const affectedElsewhere = (isShared ? crewRosters(props.event, props.team) : [])
		.filter((roster) => roster.id !== props.team.id)
		.flatMap((roster) =>
			roster.volunteers.filter(
				(volunteer) =>
					(callTimeChanged && roster.id === arriving.id) ||
					removedRoles.includes(volunteer.roleName ?? ""),
			),
		)
	// One choice for each person covers every session the crew serves.
	const affectedVolunteers = [
		...props.team.volunteers.filter(
			(volunteer) =>
				(callTimeChanged && props.team.id === arriving.id) ||
				!roleNames.includes(volunteer.roleName ?? ""),
		),
		...affectedElsewhere,
	].filter(
		(volunteer, index, all) =>
			all.findIndex((other) => other.teamMembershipId === volunteer.teamMembershipId) === index,
	)
	const reassignmentRoleName = (currentRoleName: string | null) =>
		roles.find((role) => role.originalName === currentRoleName)?.name ??
		(currentRoleName !== null && roleNames.includes(currentRoleName)
			? currentRoleName
			: (roleNames[0] ?? ""))

	const beginConfirmation = () => {
		if (!rolesAreValid) return
		if (affectedVolunteers.length === 0) {
			void save([])
			return
		}
		setActions(
			affectedVolunteers.map((volunteer) => ({
				action: "reassign",
				assignmentId: volunteer.assignmentId,
				roleName: reassignmentRoleName(volunteer.roleName),
			})),
		)
		setIsConfirming(true)
	}

	const save = async (volunteerActions: VolunteerAction[]) => {
		setIsSaving(true)
		try {
			await props.team.updateRoleRequirements({
				affectedVolunteers: volunteerActions.map((item) => ({
					action: item.action,
					assignmentId: item.assignmentId,
					roleName: item.action === "reassign" ? item.roleName : null,
				})),
				callTime: callTimeChanged
					? arrivalMode === "event-start"
						? null
						: { local: `${callDate}T${callTime}` }
					: undefined,
				roles: Object.fromEntries(
					roles.map((role) => [role.name.trim(), { count: role.count, emoji: role.emoji || null }]),
				),
			})
			toast.success("Team requirements updated.")
			props.onOpenChange(false)
		} catch {
			toast.error("The team could not be updated. Refresh and try again.")
		} finally {
			setIsSaving(false)
		}
	}

	const updateRole = (index: number, updates: Partial<RoleDraft>) =>
		setRoles((current) =>
			current.map((role, roleIndex) => (roleIndex === index ? { ...role, ...updates } : role)),
		)

	return (
		<Dialog onOpenChange={props.onOpenChange} open={props.open}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>
						{isConfirming ? (
							<Localized str="planning.confirmVolunteerChanges" />
						) : (
							<ComputedText value={`Edit ${props.team.name}`} />
						)}
					</DialogTitle>
					<DialogDescription>
						{isConfirming ? (
							<Localized str="planning.confirmVolunteerChangesDescription" />
						) : (
							<Localized str={isShared ? "crews.editHelp" : "planning.editTeamDescription"} />
						)}
					</DialogDescription>
				</DialogHeader>

				{isConfirming ? (
					<div className="grid gap-4">
						{callTimeChanged && (
							<p className="rounded-md border border-accent bg-accent/10 p-3 text-sm">
								<Localized str="planning.teamCallTimeChanged" />
							</p>
						)}
						{affectedVolunteers.map((volunteer) => {
							const action = actions.find((item) => item.assignmentId === volunteer.assignmentId)
							if (action === undefined) return null
							return (
								<div className="grid gap-2 rounded-md border p-3" key={volunteer.assignmentId}>
									<strong>
										<ComputedText value={volunteer.name} />
									</strong>
									<div className="flex flex-wrap items-center gap-3 text-sm">
										<label className="flex items-center gap-2">
											<input
												checked={action.action === "reassign"}
												onChange={() =>
													setActions((current) =>
														current.map((item) =>
															item.assignmentId === action.assignmentId
																? { ...item, action: "reassign" }
																: item,
														),
													)
												}
												type="radio"
											/>
											<Localized str="planning.reassign" />
										</label>
										<label className="flex items-center gap-2">
											<input
												checked={action.action === "drop"}
												onChange={() =>
													setActions((current) =>
														current.map((item) =>
															item.assignmentId === action.assignmentId
																? { ...item, action: "drop" }
																: item,
														),
													)
												}
												type="radio"
											/>
											<Localized str="planning.dropFromService" />
										</label>
										{action.action === "reassign" && (
											<select
												className="h-9 rounded-md border border-input bg-background px-2"
												onChange={(event) =>
													setActions((current) =>
														current.map((item) =>
															item.assignmentId === action.assignmentId
																? { ...item, roleName: event.target.value }
																: item,
														),
													)
												}
												value={action.roleName}
											>
												{roles.map((role) => (
													<option key={role.name} value={role.name}>
														<ComputedText value={`${role.emoji} ${role.name}`} />
													</option>
												))}
											</select>
										)}
									</div>
								</div>
							)
						})}
					</div>
				) : (
					<div className="grid gap-5">
						<div className="grid gap-2">
							<Label>
								<Localized str="planning.arrivalTime" />
							</Label>
							<ToggleGroup
								aria-label="Volunteer arrival time"
								className="grid w-full grid-cols-2"
								onValueChange={(value) => {
									if (value !== "call-time" && value !== "event-start") return
									setArrivalMode(value)
									setCallTimeChanged(true)
								}}
								type="single"
								value={arrivalMode}
								variant="outline"
							>
								<ToggleGroupItem className="w-full" value="call-time">
									<Localized str="planning.callTime" />
								</ToggleGroupItem>
								<ToggleGroupItem className="w-full" value="event-start">
									<Localized
										str={
											(props.event.sessions?.length ?? 0) > 1
												? "sessions.start"
												: "planning.eventStartTime"
										}
									/>
								</ToggleGroupItem>
							</ToggleGroup>
							{arrivalMode === "call-time" ? (
								<div className="grid gap-2">
									<Label htmlFor="team-call-time">
										<Localized str="planning.callTime" />
									</Label>
									<Input
										id="team-call-time"
										onChange={(event) => {
											setCallTime(event.target.value)
											setCallTimeChanged(true)
										}}
										required
										type="time"
										value={callTime}
									/>
									<label className="flex items-center gap-2 text-sm">
										<input
											checked={usesDifferentCallDate}
											onChange={(event) => {
												const usesDifferentDate = event.target.checked
												setUsesDifferentCallDate(usesDifferentDate)
												if (!usesDifferentDate) setCallDate(initialDraft.serviceDate)
												setCallTimeChanged(true)
											}}
											type="checkbox"
										/>
										<Localized str="planning.useDifferentDay" />
									</label>
									{usesDifferentCallDate && (
										<div className="grid gap-2">
											<Label htmlFor="team-call-date">
												<Localized str="planning.callDate" />
											</Label>
											<Input
												id="team-call-date"
												onChange={(event) => {
													setCallDate(event.target.value)
													setCallTimeChanged(true)
												}}
												type="date"
												value={callDate}
											/>
										</div>
									)}
								</div>
							) : (
								<p className="text-sm text-muted-foreground">
									<Localized
										str={
											(props.event.sessions?.length ?? 0) > 1
												? "sessions.arrival"
												: "planning.eventStartArrivalDescription"
										}
									/>
								</p>
							)}
							<p className="text-xs text-muted-foreground">
								<Localized str="planning.callTimeChangeDescription" />
							</p>
						</div>
						<div className="grid gap-3">
							<Label>
								<Localized str="planning.serviceRoles" />
							</Label>
							{roles.map((role, index) => (
								<div className="grid grid-cols-[5rem_1fr_5rem_auto] gap-2" key={role.id}>
									<Popover
										onOpenChange={(open) => setEmojiPickerRoleId(open ? role.id : null)}
										open={emojiPickerRoleId === role.id}
									>
										<PopoverTrigger asChild>
											<Button
												aria-label={`Choose emoji for ${role.name || `role ${index + 1}`}`}
												type="button"
												variant="outline"
											>
												{role.emoji || "✨"}
											</Button>
										</PopoverTrigger>
										<PopoverContent align="start" className="h-96 w-80 p-0">
											<EmojiPicker
												onEmojiSelect={({ emoji }) => {
													updateRole(index, { emoji })
													setEmojiPickerRoleId(null)
												}}
											>
												<EmojiPickerSearch />
												<EmojiPickerContent />
											</EmojiPicker>
										</PopoverContent>
									</Popover>
									<Input
										aria-label={`Name for role ${index + 1}`}
										onChange={(event) => updateRole(index, { name: event.target.value })}
										placeholder="Role name"
										value={role.name}
									/>
									<Input
										aria-label={`Volunteer count for ${role.name || `role ${index + 1}`}`}
										min="1"
										onChange={(event) => updateRole(index, { count: Number(event.target.value) })}
										type="number"
										value={role.count}
									/>
									<Button
										aria-label={`Remove ${role.name || "role"}`}
										onClick={() =>
											setRoles((current) => current.filter((_, roleIndex) => roleIndex !== index))
										}
										size="icon"
										type="button"
										variant="ghost"
									>
										<Trash2 />
									</Button>
								</div>
							))}
							<Button
								className="w-fit"
								onClick={() =>
									setRoles((current) => [
										...current,
										createRoleDraft({
											count: 1,
											emoji: "",
											name: "",
											originalName: null,
										}),
									])
								}
								type="button"
								variant="outline"
							>
								<Plus /> <Localized str="planning.addRole" />
							</Button>
						</div>
					</div>
				)}
				<DialogFooter>
					<Button
						disabled={isSaving}
						onClick={() => (isConfirming ? setIsConfirming(false) : props.onOpenChange(false))}
						type="button"
						variant="ghost"
					>
						<Localized str="planning.cancel" />
					</Button>
					<Button
						disabled={
							isSaving ||
							!rolesAreValid ||
							(isConfirming &&
								actions.some(
									(action) => action.action === "reassign" && !roleNames.includes(action.roleName),
								))
						}
						onClick={() => (isConfirming ? void save(actions) : beginConfirmation())}
						type="button"
					>
						{isConfirming ? (
							<Localized str="planning.applyChanges" />
						) : (
							<Localized str="planning.saveChanges" />
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
