import { ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Localized } from "@/localization"
import { isOnlyOneThatDay } from "./layout"
import type { SessionMenuProps } from "./types"

/** The same choices serve the right-click menu and the "…" button's menu. */
const menuParts = {
	context: { Item: ContextMenuItem, Separator: ContextMenuSeparator },
	dropdown: { Item: DropdownMenuItem, Separator: DropdownMenuSeparator },
}

export function SessionMenu({ kind, event, session, menu }: SessionMenuProps) {
	const { Item, Separator } = menuParts[kind]
	const isOnlyOne = isOnlyOneThatDay(event, session)

	return (
		<>
			<Item onSelect={() => menu("clone", session)}>
				<Localized str="sessions.clone" />
			</Item>
			<Item onSelect={() => menu("edit", session)}>
				<Localized str="sessions.edit" />
			</Item>
			<Separator />
			<Item disabled={isOnlyOne} onSelect={() => menu("delete", session)} variant="destructive">
				<Localized str={isOnlyOne ? "sessions.onlyOne" : "sessions.delete"} />
			</Item>
		</>
	)
}
