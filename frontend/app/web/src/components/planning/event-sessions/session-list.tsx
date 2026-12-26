import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ComputedText, Localized, useSimpleLocalizedString, useTranslation } from "@/localization"
import { sessionsByDay } from "./layout"
import { SessionRow } from "./session-row"
import { sessionDay } from "./session-times"
import type { SessionListProps } from "./types"

/** Every session under its day, one line each. */
export function SessionList({
	event,
	selectedId,
	onOpen,
	menu,
	dayLabel,
	details,
	onAdd,
}: SessionListProps) {
	const { activeLocale } = useTranslation()
	const title = useSimpleLocalizedString("sessions.title")

	return (
		<section aria-label={title} className="flex flex-col gap-6">
			{sessionsByDay(event).map(({ dayOffset, sessions }) => (
				<div className="flex flex-col gap-2" key={dayOffset}>
					<h2 className="font-serif text-xl font-semibold">
						<ComputedText
							value={dayLabel?.(dayOffset) ?? sessionDay(sessions[0], event, activeLocale)}
						/>
					</h2>
					<ul className="divide-y rounded-xl border bg-card">
						{sessions.map((session) => (
							<li key={session.id}>
								<SessionRow
									details={details?.(session)}
									event={event}
									isSelected={selectedId === undefined ? undefined : selectedId === session.id}
									menu={menu}
									onOpen={onOpen && (() => onOpen(session.id))}
									session={session}
								/>
							</li>
						))}
					</ul>
				</div>
			))}
			{onAdd && (
				<Button className="self-start" onClick={onAdd} type="button" variant="outline">
					<Plus data-icon="inline-start" />
					<Localized str="sessions.add" />
				</Button>
			)}
		</section>
	)
}
