import type { EventSessionResponse } from "@porphyra/frontend/api/types"

import type { TeamRostersProps } from "../team-rosters/types"

export type SessionPlanProps = TeamRostersProps & {
	session: EventSessionResponse
	onBack: () => void
}
