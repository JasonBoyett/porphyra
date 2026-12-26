import type { EventSessionResponse } from "@porphyra/frontend/api/types"

const reminderMs = 7 * 86_400_000

/** How an unconfirmed session stands. Confirmed sessions have no state. */
export const pendingState = (
	session: Pick<EventSessionResponse, "isPending" | "confirmBefore">,
	now: number,
): "pending" | "soon" | "lapsed" | null => {
	if (!session.isPending || !session.confirmBefore) return null
	const remaining = Date.parse(session.confirmBefore) - now
	if (remaining <= 0) return "lapsed"
	return remaining <= reminderMs ? "soon" : "pending"
}
