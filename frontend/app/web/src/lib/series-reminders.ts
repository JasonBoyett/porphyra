import type { RecurringSchedule } from "@porphyra/frontend/api/types"

// Refresh when a date becomes visible, changes urgency or starts.
export function seriesRefreshInterval({ state }: { state: { data?: RecurringSchedule } }) {
	let nextChange = Infinity
	for (const series of state.data?.series ?? []) {
		if (series.nextVisibilityAt) {
			nextChange = Math.min(nextChange, Date.parse(series.nextVisibilityAt))
		}
		if (!series.upcoming.length) continue
		const start = Date.parse(series.upcoming[0])
		const nextThreshold =
			series.urgency === "severe"
				? 0
				: series.urgency === "warning"
					? series.severeDays
					: series.reminderDays
		nextChange = Math.min(nextChange, start - nextThreshold * 86_400_000)
	}
	if (!Number.isFinite(nextChange)) return false
	return Math.max(1000, Math.min(86_400_000, nextChange - Date.now() + 1000))
}
