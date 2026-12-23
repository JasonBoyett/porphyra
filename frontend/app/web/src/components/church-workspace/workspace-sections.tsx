import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CampusAvatar } from "@/components/structure/campus-avatar"
import { Separator } from "@/components/ui/separator"
import { ComputedText, Localized } from "@/localization"
import type { ChurchWorkspaceChurch } from "./types"

type SummaryLabelKey =
	"churchWorkspace.campuses" | "churchWorkspace.locations" | "churchWorkspace.ministries"
type CampusTitleKey = "churchWorkspace.campusTitle" | "churchWorkspace.singleLocationTitle"
type CampusDescriptionKey =
	"churchWorkspace.campusDescription" | "churchWorkspace.singleLocationDescription"

type SummaryDestination = "campuses" | "ministries"

const destinationRoutes = {
	campuses: "/app/planning/$churchId/campuses",
	ministries: "/app/planning/$churchId/ministries",
} as const

/** A count that opens the page where that part of the church is managed. */
export const SummaryCard = ({
	churchId,
	destination,
	icon,
	label,
	value,
}: {
	churchId: string
	destination: SummaryDestination
	icon: ReactNode
	label: SummaryLabelKey
	value: number
}) => (
	<Link
		className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
		params={{ churchId }}
		to={destinationRoutes[destination]}
	>
		<Card className="h-full transition-colors hover:border-primary">
			<CardContent className="flex items-center gap-4 pt-6">
				<div className="rounded-xl bg-primary/10 p-3 text-primary">{icon}</div>
				<div>
					<p className="font-serif text-3xl font-bold">
						<ComputedText value={value} />
					</p>
					<p className="text-sm text-muted-foreground">
						<Localized str={label} />
					</p>
				</div>
			</CardContent>
		</Card>
	</Link>
)

export const CampusListCard = ({
	campuses,
	description,
	title,
}: {
	campuses: ChurchWorkspaceChurch["campuses"]
	description: CampusDescriptionKey
	title: CampusTitleKey
}) => (
	<Card>
		<CardHeader>
			<CardTitle className="font-serif text-2xl">
				<Localized str={title} />
			</CardTitle>
			<CardDescription>
				<Localized str={description} />
			</CardDescription>
		</CardHeader>
		<CardContent className="flex flex-col gap-4">
			{campuses.map((campus, index) => (
				<div key={campus.id}>
					{index > 0 && <Separator className="mb-4" />}
					<div className="flex items-start gap-3">
						<CampusAvatar className="size-12" src={campus.avatarUrl} />
						<div className="min-w-0 flex-1">
							<p className="font-semibold">
								<ComputedText value={campus.name} />
							</p>
							<p className="text-sm text-muted-foreground">
								<ComputedText value={campus.location.city ?? campus.location.timeZone} />
							</p>
						</div>
					</div>
				</div>
			))}
		</CardContent>
	</Card>
)
