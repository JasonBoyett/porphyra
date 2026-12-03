import type { ComponentProps, ReactNode } from "react"

import type { Card } from "@/components/ui/card"

export type DatedCardProps = Omit<ComponentProps<typeof Card>, "children"> & {
	children: ReactNode
	dateTime: string
	timeZone: string
}
