import { useTranslation } from "@/localization"

/** "Morning Band". A crew already named after its team is not named twice. */
export function useCrewLabel() {
	const { resolveShared } = useTranslation()
	return (crew: string, team: string) =>
		crew.toLowerCase().includes(team.toLowerCase())
			? crew
			: resolveShared("crews.named", { crew, team })
}
