import type { FormEvent } from "react"
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from "lucide-react"

import { DoorFields } from "@/components/planning/event-doors/door-fields"
import { doorsFromForm } from "@/components/planning/event-doors/input"
import { openingSession } from "../event-sessions/layout"
import { Button } from "@/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
	Field,
	FieldContent,
	FieldDescription,
	FieldGroup,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Progress } from "@/components/ui/progress"
import { dateTimeLocalValue } from "@/lib/date-time"
import { ComputedText, Localized } from "@/localization"
import { SetupSessions } from "./setup-sessions"
import type {
	EventDetailsInput,
	EventSetupChurch,
	EventSetupDraft,
	EventSetupProps,
	EventSetupStep,
} from "./types"

const steps: EventSetupStep[] = ["details", "ministries", "teams"]
const stepLabels = {
	details: "planning.eventSetupStep.details",
	ministries: "planning.eventSetupStep.ministries",
	teams: "planning.eventSetupStep.teams",
} as const

const detailsFromForm = (
	form: HTMLFormElement,
	church: EventSetupChurch,
	draft: EventSetupDraft | undefined,
): EventDetailsInput => {
	const data = new FormData(form)
	const endsAt = String(data.get("endsAt"))
	const campusId = String(data.get("campusId"))
	const campus = church.campuses.find((candidate) => candidate.id === campusId)
	if (campus === undefined) throw new Error("The selected campus is unavailable.")
	const campusChanged = draft !== undefined && draft.campusId !== campusId
	const timeZone = draft !== undefined && !campusChanged ? draft.timeZone : campus.location.timeZone

	return {
		...doorsFromForm(data),
		campusId,
		description: "",
		endsAt: endsAt === "" ? null : { local: endsAt },
		startsAt: { local: String(data.get("startsAt")) },
		timeZone,
		timezoneChange:
			draft !== undefined && draft.timeZone !== timeZone ? "preserve_wall_time" : undefined,
		title: String(data.get("title")),
	}
}

export const EventSetup = (props: EventSetupProps) => {
	const { church, isPending, step } = props
	const draft = props.mode === "edit" ? props.draft : undefined
	const eventTimeZone = draft?.timeZone ?? church.campuses[0]?.location.timeZone ?? "UTC"
	const stepIndex = steps.indexOf(step)
	const selectedMinistryIds = new Set(draft?.ministries.map((ministry) => ministry.ministryId))

	const submitDetails = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const input = detailsFromForm(event.currentTarget, church, draft)
		if (props.mode === "create") await props.onCreate(input)
		else await props.onSaveDetails(input)
	}

	const submitMinistries = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		if (props.mode !== "edit") return
		const data = new FormData(event.currentTarget)
		await props.onSaveMinistries(data.getAll("ministryId").map(String))
	}

	const submitTeams = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		if (props.mode !== "edit") return
		const data = new FormData(event.currentTarget)
		await props.onSaveTeams(
			Object.fromEntries(
				(draft?.ministries ?? []).map((ministry) => [
					ministry.ministryId,
					data.getAll(`teams:${ministry.ministryId}`).map(String),
				]),
			),
		)
		const submitter = (event.nativeEvent as SubmitEvent).submitter
		if (submitter instanceof HTMLButtonElement && submitter.value === "publish") {
			await props.onPublish()
		}
	}

	const changeStep = (nextStep: EventSetupStep) => {
		if (props.mode === "edit") props.onStepChange(nextStep)
	}

	return (
		<main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-12">
			<header className="flex max-w-2xl flex-col gap-3">
				<p className="text-muted-foreground text-sm">
					<ComputedText value={church.name} />
				</p>
				<h1 className="font-serif text-3xl font-bold">
					<Localized str="planning.eventSetupTitle" />
				</h1>
				<p className="text-muted-foreground">
					<Localized str="planning.eventSetupDescription" />
				</p>
			</header>

			<nav aria-label="Event setup progress" className="flex flex-col gap-3">
				<Progress value={((stepIndex + 1) / steps.length) * 100} />
				<ol className="grid grid-cols-3 gap-3">
					{steps.map((candidate, index) => {
						const isAvailable = draft !== undefined || candidate === "details"
						return (
							<li key={candidate}>
								<button
									className="flex w-full items-center gap-2 text-start text-sm disabled:cursor-not-allowed disabled:opacity-50"
									disabled={!isAvailable || isPending}
									onClick={() => changeStep(candidate)}
									type="button"
								>
									<span className="flex size-7 shrink-0 items-center justify-center rounded-full border font-medium">
										<ComputedText value={String(index + 1)} />
									</span>
									<Localized str={stepLabels[candidate]} />
								</button>
							</li>
						)
					})}
				</ol>
			</nav>

			{step === "details" ? (
				<Card>
					<form className="flex flex-col" onSubmit={submitDetails}>
						<CardHeader>
							<CardTitle>
								<Localized str="planning.eventDetails" />
							</CardTitle>
							<CardDescription>
								<Localized str="planning.eventDetailsDescription" />
							</CardDescription>
						</CardHeader>
						<CardContent>
							<FieldGroup>
								<Field>
									<FieldLabel htmlFor="event-title">
										<Localized str="planning.eventTitle" />
									</FieldLabel>
									<Input defaultValue={draft?.title} id="event-title" name="title" required />
								</Field>
								<Field>
									<FieldLabel htmlFor="event-campus">
										<Localized str="planning.campus" />
									</FieldLabel>
									<NativeSelect
										defaultValue={draft?.campusId}
										id="event-campus"
										name="campusId"
										required
									>
										{church.campuses.map((campus) => (
											<NativeSelectOption key={campus.id} label={campus.name} value={campus.id} />
										))}
									</NativeSelect>
								</Field>
								<div className="grid gap-4 sm:grid-cols-2">
									<Field>
										<FieldLabel htmlFor="event-starts-at">
											<Localized str="planning.startsAt" />
										</FieldLabel>
										<Input
											defaultValue={dateTimeLocalValue(draft?.startsAt, eventTimeZone)}
											id="event-starts-at"
											name="startsAt"
											required
											type="datetime-local"
										/>
									</Field>
									<Field>
										<FieldLabel htmlFor="event-ends-at">
											<Localized str="planning.endsAtOptional" />
										</FieldLabel>
										<Input
											defaultValue={dateTimeLocalValue(draft?.endsAt, eventTimeZone)}
											id="event-ends-at"
											name="endsAt"
											type="datetime-local"
										/>
									</Field>
								</div>
								<DoorFields event={draft} />
							</FieldGroup>
						</CardContent>
						<CardFooter className="justify-end">
							<Button disabled={isPending} type="submit">
								<Localized str={"planning.saveAndContinue"} />
								<ArrowRightIcon data-icon="inline-end" />
							</Button>
						</CardFooter>
					</form>
				</Card>
			) : null}

			{step === "ministries" && draft !== undefined ? (
				<Card>
					<form className="flex flex-col" onSubmit={submitMinistries}>
						<CardHeader>
							<CardTitle>
								<Localized str="planning.chooseMinistries" />
							</CardTitle>
							<CardDescription>
								<Localized str="planning.chooseMinistriesDescription" />
							</CardDescription>
						</CardHeader>
						<CardContent>
							<FieldSet>
								<FieldLegend className="sr-only">
									<Localized str="planning.ministries" />
								</FieldLegend>
								<FieldGroup>
									{church.ministries.map((ministry) => (
										<Field key={ministry.id} orientation="horizontal">
											<Checkbox
												defaultChecked={selectedMinistryIds.has(ministry.id)}
												id={`ministry-${ministry.id}`}
												name="ministryId"
												value={ministry.id}
											/>
											<FieldContent>
												<FieldLabel htmlFor={`ministry-${ministry.id}`}>
													<ComputedText value={ministry.name} />
												</FieldLabel>
												<FieldDescription>
													<Localized
														pluralize
														str="planning.ministryTeamCount"
														values={{ count: ministry.teams.length }}
													/>
												</FieldDescription>
											</FieldContent>
										</Field>
									))}
								</FieldGroup>
							</FieldSet>
						</CardContent>
						<CardFooter className="justify-between">
							<Button
								disabled={isPending}
								onClick={() => changeStep("details")}
								type="button"
								variant="outline"
							>
								<ArrowLeftIcon data-icon="inline-start" />
								<Localized str="planning.back" />
							</Button>
							<Button disabled={isPending} type="submit">
								<Localized str="planning.saveAndContinue" />
								<ArrowRightIcon data-icon="inline-end" />
							</Button>
						</CardFooter>
					</form>
				</Card>
			) : null}

			{step === "teams" && props.mode === "edit" && props.sessions && (
				<SetupSessions event={props.draft} {...props.sessions} />
			)}

			{step === "teams" && draft !== undefined ? (
				<Card>
					<form className="flex flex-col" onSubmit={submitTeams}>
						<CardHeader>
							<CardTitle>
								<Localized str="planning.chooseTeams" />
							</CardTitle>
							<CardDescription>
								{(draft.sessions?.length ?? 0) > 1 ? (
									<Localized
										str="sessions.draftTeams"
										values={{
											name: openingSession(draft)?.name ?? draft.title,
										}}
									/>
								) : (
									<Localized str="planning.chooseTeamsDescription" />
								)}
							</CardDescription>
						</CardHeader>
						<CardContent className="flex flex-col gap-8">
							{draft.ministries.length === 0 ? (
								<p className="text-muted-foreground">
									<Localized str="planning.noMinistriesSelected" />
								</p>
							) : (
								draft.ministries.map((eventMinistry) => {
									const ministry = church.ministries.find(
										(candidate) => candidate.id === eventMinistry.ministryId,
									)
									if (ministry === undefined) return null
									const selectedTeamIds = new Set(eventMinistry.teams.map((team) => team.teamId))
									return (
										<FieldSet key={ministry.id}>
											<FieldLegend>
												<ComputedText value={ministry.name} />
											</FieldLegend>
											<FieldGroup>
												{ministry.teams.map((team) => (
													<Field key={team.id} orientation="horizontal">
														<Checkbox
															defaultChecked={selectedTeamIds.has(team.id)}
															id={`team-${team.id}`}
															name={`teams:${ministry.id}`}
															value={team.id}
														/>
														<FieldLabel htmlFor={`team-${team.id}`}>
															<ComputedText value={team.name} />
														</FieldLabel>
													</Field>
												))}
											</FieldGroup>
										</FieldSet>
									)
								})
							)}
						</CardContent>
						<CardFooter className="flex-wrap justify-between gap-3">
							<Button
								disabled={isPending}
								onClick={() => changeStep("ministries")}
								type="button"
								variant="outline"
							>
								<ArrowLeftIcon data-icon="inline-start" />
								<Localized str="planning.back" />
							</Button>
							<div className="flex gap-3">
								<Button disabled={isPending} type="submit" variant="outline">
									<Localized str="planning.saveTeams" />
								</Button>
								<Button disabled={isPending} name="intent" type="submit" value="publish">
									<CheckIcon data-icon="inline-start" />
									<Localized str="planning.publishEvent" />
								</Button>
							</div>
						</CardFooter>
					</form>
				</Card>
			) : null}
		</main>
	)
}
