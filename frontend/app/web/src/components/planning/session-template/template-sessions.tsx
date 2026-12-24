import { useSimpleLocalizedString } from "@/localization"
import { isOnlyOneThatDay } from "../event-sessions/layout"
import { SessionList } from "../event-sessions/session-list"
import { asPlan, cloneSlot, newSlot } from "./template-drafts"
import type { TemplateSessionsProps } from "./types"
import { useDayLabel } from "./use-day-label"
import { usePartNames } from "./use-part-names"

/** The planning page's session list, changing a template that is not saved yet. */
export function TemplateSessions({
	draft,
	selectedKey,
	onSelect,
	onChange,
	onRemove,
}: TemplateSessionsProps) {
	const dayLabel = useDayLabel()
	const partNames = usePartNames()
	const newSessionName = useSimpleLocalizedString("templates.newSession")
	const plan = asPlan(draft)

	const add = () => {
		const added = newSlot(newSessionName)
		onChange({ ...draft, slots: [...draft.slots, added] })
		onSelect(added.key)
	}

	return (
		<SessionList
			dayLabel={dayLabel}
			event={plan}
			menu={(action, session) => {
				if (action === "edit") onSelect(session.id)
				else if (action === "clone") {
					const cloned = cloneSlot(draft, session.id, partNames)
					onChange(cloned.draft)
					onSelect(cloned.key)
				} else if (!isOnlyOneThatDay(plan, session)) onRemove(session.id)
			}}
			onAdd={draft.slots.length < 100 ? add : undefined}
			onOpen={onSelect}
			selectedId={selectedKey}
		/>
	)
}
