import { useSimpleLocalizedString } from "@/localization"

/** What to call a crew that starts at each part of the day. */
export const usePartNames = () => ({
	morning: useSimpleLocalizedString("blocks.morning"),
	afternoon: useSimpleLocalizedString("blocks.afternoon"),
	evening: useSimpleLocalizedString("blocks.evening"),
})
