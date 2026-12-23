import { useState } from "react"
import { MapPin } from "lucide-react"

/** Falls back to the pin if the link is broken, rather than showing a broken image. */
export const CampusAvatarImage = ({ src }: { src: string }) => {
	const [failed, setFailed] = useState(false)

	if (failed) return <MapPin aria-hidden="true" />

	return (
		<img
			alt=""
			className="size-full object-cover"
			loading="lazy"
			onError={() => setFailed(true)}
			src={src}
		/>
	)
}
