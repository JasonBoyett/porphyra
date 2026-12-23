import { Link } from "@tanstack/react-router"
import { EllipsisIcon, PlusIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Localized } from "@/localization"

export const ChurchPickerActions = () => (
	<DropdownMenu>
		<DropdownMenuTrigger asChild>
			<Button className="size-11 shrink-0" size="icon" variant="ghost">
				<EllipsisIcon aria-hidden="true" />
				<span className="sr-only">
					<Localized str="planning.churchPickerActions" />
				</span>
			</Button>
		</DropdownMenuTrigger>

		<DropdownMenuContent align="end">
			<DropdownMenuGroup>
				<DropdownMenuItem asChild>
					<Link to="/app/planning/new">
						<PlusIcon aria-hidden="true" />
						<Localized str="planning.createChurch" />
					</Link>
				</DropdownMenuItem>
			</DropdownMenuGroup>
		</DropdownMenuContent>
	</DropdownMenu>
)
