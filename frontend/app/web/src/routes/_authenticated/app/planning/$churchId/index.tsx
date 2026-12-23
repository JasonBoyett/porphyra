import { createFileRoute } from "@tanstack/react-router"

import {
	isDayKey,
	isMonthKey,
	monthKeyOf,
	monthRequestRange,
} from "@/components/church-calendar/days"
import { ChurchWorkspace } from "@/components/church-workspace"
import { seriesRefreshInterval } from "@/lib/series-reminders"
import type { ChurchWorkspaceActions } from "@/components/church-workspace/types"

// Urgency depends on the clock, so the calendar re-asks now and then even without a change.
const calendarRefreshInterval = 10 * 60 * 1000

type ChurchCalendarSearch = {
	/** The displayed month as `YYYY-MM`. Defaults to the current month. */
	month?: string
	/** The selected day as `YYYY-MM-DD`. Defaults to the whole month. */
	day?: string
}

export const Route = createFileRoute("/_authenticated/app/planning/$churchId/")({
	component: ChurchManagementRoute,
	validateSearch: (search: Record<string, unknown>): ChurchCalendarSearch => {
		if (isDayKey(search.day)) return { day: search.day, month: search.day.slice(0, 7) }
		return isMonthKey(search.month) ? { month: search.month } : {}
	},
})

function ChurchManagementRoute() {
	const { churchId } = Route.useParams()
	const { month: monthSearch, day } = Route.useSearch()
	const { apiClient } = Route.useRouteContext()
	const navigate = Route.useNavigate()
	const month = monthSearch ?? monthKeyOf(new Date())

	const dashboard = apiClient.getDashboard.useQuery()
	const events = apiClient.getCampusEvents.useQuery()
	const recurring = apiClient.getRecurringEvents.useQuery(
		{ church_id: churchId },
		{ refetchInterval: seriesRefreshInterval },
	)
	const calendar = apiClient.getEventCalendar.useQuery(
		{ church_id: churchId, ...monthRequestRange(month) },
		{ refetchInterval: calendarRefreshInterval },
	)
	const saveSeries = apiClient.saveRecurringEvent.useMutation()
	const permissions = apiClient.getChurchPermissions.useQuery({ church_id: churchId })
	const updateCampus = apiClient.updateCampus.useMutation()
	const createMinistry = apiClient.createMinistry.useMutation()
	const createTeam = apiClient.createTeam.useMutation()
	const createDraft = apiClient.createCampusEventDraft.useMutation()

	const church = dashboard.data?.churches.find((candidate) => candidate.id === churchId)
	const churchPermissions = permissions.data?.permissions ?? []
	const canManageChurch = churchPermissions.includes("roles.manage")
	const showSetup =
		canManageChurch &&
		church?.ministries.length === 0 &&
		recurring.data?.series.length === 0 &&
		events.data?.some((event) => event.churchId === churchId) === false
	const eventCampuses = (church?.campuses ?? []).filter(
		(campus) =>
			churchPermissions.includes("events.manage") ||
			permissions.data?.campuses[campus.id]?.permissions.includes("events.manage"),
	)

	const actions: ChurchWorkspaceActions = {
		eventCampuses,
		onCreateSeries: async (input) => {
			await saveSeries.mutateAsync(input)
			await navigate({ params: { churchId }, to: "/app/planning/$churchId/events" })
		},

		onCreateEvent: async (input) => {
			const draft = await createDraft.mutateAsync({ ...input, churchId })
			await navigate({
				params: { churchId, eventId: draft.id },
				search: { step: "ministries" },
				to: "/app/planning/$churchId/events/$eventId/setup",
			})
		},

		onCreateMinistry: canManageChurch
			? async (name) => {
					await createMinistry.mutateAsync({ church_id: churchId, name })
				}
			: undefined,

		onCreateTeam: canManageChurch
			? async (ministryId, name) => {
					await createTeam.mutateAsync({ church_id: churchId, ministry_id: ministryId, name })
				}
			: undefined,

		onUpdateCampus: canManageChurch
			? async (campusId, input) => {
					await updateCampus.mutateAsync({ ...input, campus_id: campusId, church_id: churchId })
				}
			: undefined,
	}

	return (
		<ChurchWorkspace
			actions={actions}
			church={church}
			isError={dashboard.isError}
			isLoading={dashboard.isLoading}
			showSetup={showSetup}
			calendar={{
				calendar: calendar.data,
				isError: calendar.isError,
				isLoading: calendar.isLoading,
				month,
				selectedDay: day ?? null,
				// Changing the month drops the day, which belongs to the month it was picked in.
				onMonthChange: (nextMonth) => navigate({ search: { month: nextMonth }, replace: true }),
				onSelectDay: (nextDay) =>
					navigate({
						search: { month: nextDay?.slice(0, 7) ?? month, day: nextDay ?? undefined },
						replace: true,
					}),
			}}
		/>
	)
}
