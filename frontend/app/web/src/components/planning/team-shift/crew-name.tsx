import { ComputedText } from "@/localization"
import type { CrewNameProps } from "./types"
import { useCrewLabel } from "./use-crew-label"

export function CrewName({ crew, team }: CrewNameProps) {
	const crewLabel = useCrewLabel()
	return <ComputedText value={crewLabel(crew, team)} />
}
