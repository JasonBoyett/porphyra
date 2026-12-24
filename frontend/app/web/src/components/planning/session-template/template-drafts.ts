import type {
	ApiOperationInput,
	EventSessionResponse,
	SeriesTeam,
	SessionTemplateDetails,
	TemplateSlot,
} from "@porphyra/frontend/api/types"
import { partOfDay, suggestedCloneTime, type SessionPlan } from "../event-sessions/layout"
import { serializeTeam, toDrafts } from "../series-editor/team-drafts"
import type { TeamDraft } from "../series-editor/types"
import { unusedName, type Crew } from "../team-shift/crews"

export type SlotDraft = Omit<TemplateSlot, "teams" | "dayOffset"> & {
	key: string
	dayOffset: number
	teams: TeamDraft[]
}
/** `crews` holds each team's own crews: the sessions the same people serve together. */
export type TemplateDraft = { slots: SlotDraft[]; crews: Crew[] }

type SavedTemplate = Omit<ApiOperationInput<"saveSessionTemplate">, "church_id">

const dayLength = 24 * 60 * 60 * 1000
const newSessionStart = "10:00"

/** `firstSlot` starts a new template; a saved one brings its own sessions. */
export function toTemplateDraft(
	template: SessionTemplateDetails | undefined,
	firstSlot?: TemplateSlot,
): TemplateDraft {
	const slots = (template?.sessions ?? (firstSlot ? [firstSlot] : [])).map((slot) => ({
		...slot,
		key: slot.id ?? crypto.randomUUID(),
		dayOffset: slot.dayOffset ?? 0,
		teams: toDrafts(slot.teams ?? []),
	}))
	const shifts = (template?.shifts ?? []).map((shift) => ({
		id: shift.id ?? crypto.randomUUID(),
		name: shift.name,
		sessionIds: shift.sessionIndexes.map((index) => slots[index].key),
		teamIds: shift.teamIds ?? [],
	}))
	const teamIds = [...new Set(slots.flatMap((slot) => slot.teams.map((team) => team.teamId)))]
	const crews = teamIds.flatMap((teamId) => {
		const own = shifts.filter((shift) => shift.teamIds.includes(teamId))
		// One saved for several teams is given to each, so each can change its own.
		return (own.length ? own : shifts.filter((shift) => !shift.teamIds.length)).map((shift) =>
			shift.teamIds.length === 1 ? shift : { ...shift, id: crypto.randomUUID(), teamIds: [teamId] },
		)
	})
	return tidy({
		slots: slots.map((slot) => ({ ...slot, teams: teamPerCrew(slot, crews) })),
		crews,
	})
}

/** Give each crew its own team, where one was saved for all the crews there. */
function teamPerCrew(slot: SlotDraft, crews: Crew[]): TeamDraft[] {
	return slot.teams.flatMap((team) => {
		if (team.shiftId) return [team]
		const isSetUp = (crew: Crew) =>
			slot.teams.some((item) => item.teamId === team.teamId && item.shiftId === crew.id)
		const waiting = crews.filter(
			(crew) =>
				crew.teamIds?.includes(team.teamId) && crew.sessionIds.includes(slot.key) && !isSetUp(crew),
		)
		return waiting.length > 0
			? waiting.map((crew) => ({ ...structuredClone(team), shiftId: crew.id }))
			: [team]
	})
}

/**
 * Bring crews in line with the teams that name them. One session alone needs no
 * crew, and a team without one cannot also be where its own crews serve.
 */
export function tidy({ slots, crews }: TemplateDraft): TemplateDraft {
	const serving = crews
		.map((crew) => ({
			...crew,
			sessionIds: slots
				.filter((slot) => slot.teams.some((team) => team.shiftId === crew.id))
				.map((slot) => slot.key),
		}))
		.filter((crew) => crew.sessionIds.length > 1)
	const isServing = (team: TeamDraft) => serving.some((crew) => crew.id === team.shiftId)

	return {
		slots: slots.map((slot) => ({
			...slot,
			teams: slot.teams
				.map((team) => (team.shiftId && !isServing(team) ? { ...team, shiftId: null } : team))
				.filter((team, index, all) => {
					const same = all.filter((other) => other.teamId === team.teamId)
					return team.shiftId || (!same.some((other) => other.shiftId) && same[0] === team)
				}),
		})),
		crews: serving,
	}
}

/** A template has no date, so its days are laid out from an arbitrary one, in UTC. */
function asSession(slot: SlotDraft): EventSessionResponse {
	const [hours, minutes] = (slot.localStart || "00:00").split(":").map(Number)
	const startsAt = new Date(slot.dayOffset * dayLength)
	startsAt.setUTCHours(hours, minutes)
	return {
		id: slot.key,
		name: slot.name,
		isPublic: slot.isPublic ?? false,
		isPending: false,
		dayOffset: slot.dayOffset,
		localStart: slot.localStart,
		durationMinutes: slot.durationMinutes ?? null,
		startsAt: startsAt.toISOString(),
		endsAt: null,
	}
}

/** The template in the shape the planning page's session list draws. */
export const asPlan = ({ slots, crews }: TemplateDraft): SessionPlan => ({
	sessions: slots.map(asSession),
	shifts: crews,
	timeZone: "UTC",
})

export const newSlot = (name: string): SlotDraft => ({
	key: crypto.randomUUID(),
	name,
	dayOffset: 0,
	localStart: newSessionStart,
	durationMinutes: null,
	isPublic: false,
	teams: [],
})

type PartNames = Record<ReturnType<typeof partOfDay>, string>

const crewsWith = (draft: TemplateDraft, teamId: string) =>
	draft.crews.filter((crew) => crew.teamIds?.includes(teamId))

export type CrewToggle = {
	/** The session being edited, which the crew keeps serving. */
	openKey: string
	/** The team there, whose crew it is. */
	team: TeamDraft
	toggled: string
}

/** Add a session to a team's crew, or take it out. The team is added where it is missing. */
export function toggleCrewSession(
	draft: TemplateDraft,
	{ openKey, team, toggled }: CrewToggle,
	names: PartNames,
): TemplateDraft {
	const open = draft.slots.find((slot) => slot.key === openKey)
	if (!open) return draft

	const crew = draft.crews.find((item) => item.id === team.shiftId) ?? {
		id: crypto.randomUUID(),
		name: unusedName(names[partOfDay(open.localStart)], crewsWith(draft, team.teamId)),
		sessionIds: [openKey],
		teamIds: [team.teamId],
	}
	const member: TeamDraft = { ...team, shiftId: crew.id }
	const toggle = (teams: TeamDraft[]) => {
		if (teams.some((item) => item.shiftId === crew.id)) {
			return teams.map((item) => (item.shiftId === crew.id ? { ...item, shiftId: null } : item))
		}
		// A team there without a crew joins this one, keeping how it is set up.
		const alone = teams.find((item) => item.teamId === team.teamId && !item.shiftId)
		return alone
			? teams.map((item) => (item === alone ? { ...item, shiftId: crew.id } : item))
			: [...teams, structuredClone(member)]
	}
	return tidy({
		slots: draft.slots.map((slot) => {
			if (slot.key === openKey) {
				return { ...slot, teams: slot.teams.map((item) => (item === team ? member : item)) }
			}
			return slot.key === toggled ? { ...slot, teams: toggle(slot.teams) } : slot
		}),
		crews: draft.crews.includes(crew) ? draft.crews : [...draft.crews, crew],
	})
}

/** Repeat a session: the same teams, each with the same people. */
export function cloneSlot(
	draft: TemplateDraft,
	key: string,
	names: PartNames,
): { draft: TemplateDraft; key: string } {
	const plan = asPlan(draft)
	const original = draft.slots.find((slot) => slot.key === key)
	const session = plan.sessions?.find((item) => item.id === key)
	if (!original || !session) return { draft, key }

	const started: Crew[] = []
	const teams = original.teams.map((team) => {
		if (team.shiftId) return team
		const crew: Crew = {
			id: crypto.randomUUID(),
			name: unusedName(names[partOfDay(original.localStart)], crewsWith(draft, team.teamId)),
			sessionIds: [],
			teamIds: [team.teamId],
		}
		started.push(crew)
		return { ...team, shiftId: crew.id }
	})
	const copy: SlotDraft = {
		...original,
		id: undefined,
		key: crypto.randomUUID(),
		localStart: suggestedCloneTime(plan, session),
		teams: structuredClone(teams),
	}
	return {
		draft: tidy({
			slots: [...draft.slots.map((slot) => (slot === original ? { ...slot, teams } : slot)), copy],
			crews: [...draft.crews, ...started],
		}),
		key: copy.key,
	}
}

export const isComplete = (slot: SlotDraft) => slot.name.trim() !== "" && slot.localStart !== ""

/** Name a team's crew only where its crews are set up differently at one session. */
function serializeTeams(teams: TeamDraft[]): SeriesTeam[] {
	const saved = teams.map(serializeTeam)
	const setup = (team: SeriesTeam) => JSON.stringify({ ...team, shiftId: null })
	return saved.flatMap((team, index) => {
		const same = saved.filter((other) => other.teamId === team.teamId)
		if (same.some((other) => setup(other) !== setup(team))) return [team]
		const isFirst = saved.findIndex((other) => other.teamId === team.teamId) === index
		return isFirst ? [{ ...team, shiftId: null }] : []
	})
}

export function serializeTemplate(
	{ slots, crews }: TemplateDraft,
	template: SessionTemplateDetails | undefined,
): Pick<SavedTemplate, "id" | "expectedRevision" | "sessions" | "shifts"> {
	return {
		id: template?.id,
		expectedRevision: template?.revision,
		sessions: slots.map((slot) => ({
			id: slot.id,
			name: slot.name.trim(),
			localStart: slot.localStart,
			durationMinutes: slot.durationMinutes || null,
			dayOffset: slot.dayOffset,
			isPublic: slot.isPublic,
			teams: serializeTeams(slot.teams),
		})),
		shifts: crews.map((crew) => ({
			id: crew.id,
			name: crew.name.trim(),
			sessionIndexes: slots.flatMap((slot, index) =>
				crew.sessionIds.includes(slot.key) ? [index] : [],
			),
			teamIds: crew.teamIds,
		})),
	}
}
