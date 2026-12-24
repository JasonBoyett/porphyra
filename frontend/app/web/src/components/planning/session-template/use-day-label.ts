import { useTranslation } from "@/localization"

/** Names a template's days, which have no dates: "Event day", "2 days before". */
export function useDayLabel() {
	const { resolveShared } = useTranslation()
	return (offset: number) =>
		offset === 0
			? resolveShared("templates.eventDay")
			: resolveShared(
					offset < 0 ? "templates.daysBefore" : "templates.daysAfter",
					{ count: Math.abs(offset) },
					true,
				)
}
