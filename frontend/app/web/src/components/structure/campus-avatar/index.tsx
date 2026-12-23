import { MapPin } from "lucide-react"
import { cn } from "cn"

import { CampusAvatarImage } from "./image"
import type { CampusAvatarProps } from "./types"

/** A campus's own picture, or a map pin when it has none. */
export const CampusAvatar = ({ className, src }: CampusAvatarProps) => (
	<div
		className={cn(
			"flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/10 text-primary",
			className,
		)}
	>
		{src ? <CampusAvatarImage key={src} src={src} /> : <MapPin aria-hidden="true" />}
	</div>
)
