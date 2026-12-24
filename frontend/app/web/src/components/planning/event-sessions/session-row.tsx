import { useState } from "react"
import { cn } from "cn"
import { ChevronRight, EllipsisIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@/components/ui/context-menu"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ComputedText, Localized, useSimpleLocalizedString, useTranslation } from "@/localization"
import { pendingState } from "./pending"
import { SessionMenu } from "./session-menu"
import { sessionTime } from "./session-times"
import type { SessionRowProps } from "./types"

export function SessionRow({ event, session, isSelected, onOpen, menu, details }: SessionRowProps) {
	const { activeLocale } = useTranslation()
	const [now] = useState(() => Date.now())
	const time = sessionTime(session, event, activeLocale)
	const options = useSimpleLocalizedString("sessions.options", {
		session: `${session.name}, ${time}`,
	})
	const opensScreen = onOpen !== undefined && isSelected === undefined

	const summary = (
		<>
			<time className="w-24 shrink-0 font-semibold" dateTime={session.startsAt}>
				<ComputedText value={time} />
			</time>
			<span className="min-w-0 flex-1 basis-32 wrap-anywhere">
				<ComputedText value={session.name} />
			</span>
			{session.isPending && (
				<Badge variant="secondary">
					<Localized
						str={pendingState(session, now) === "lapsed" ? "sessions.lapsed" : "sessions.pending"}
					/>
				</Badge>
			)}
			{details}
		</>
	)
	const summaryClass =
		"flex min-h-14 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-start"

	const row = (
		<div className={cn("flex items-center", isSelected && "bg-accent/30")}>
			{onOpen ? (
				<button
					aria-pressed={isSelected}
					className={cn(
						summaryClass,
						"rounded-lg outline-none select-none hover:bg-secondary/40 focus-visible:ring-3 focus-visible:ring-ring/50",
					)}
					onClick={onOpen}
					type="button"
				>
					{summary}
					{opensScreen && (
						<ChevronRight
							aria-hidden="true"
							className="size-4 text-muted-foreground rtl:rotate-180"
						/>
					)}
				</button>
			) : (
				<div className={summaryClass}>{summary}</div>
			)}
			{menu && (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							aria-label={options}
							className="me-1 size-11 shrink-0"
							size="icon"
							type="button"
							variant="ghost"
						>
							<EllipsisIcon aria-hidden="true" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<SessionMenu event={event} kind="dropdown" menu={menu} session={session} />
					</DropdownMenuContent>
				</DropdownMenu>
			)}
		</div>
	)
	if (!menu) return row

	return (
		<ContextMenu>
			<ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
			<ContextMenuContent>
				<SessionMenu event={event} kind="context" menu={menu} session={session} />
			</ContextMenuContent>
		</ContextMenu>
	)
}
