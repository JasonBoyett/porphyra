import { Link } from "@tanstack/react-router"
import { AlertCircle, Building2, MapPin, Plus } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ComputedText, Localized, LocalizationScope } from "@/localization"
import { ChurchPickerActions } from "./church-picker-actions"
import type { ChurchPickerProps } from "./types"

type Campus = ChurchPickerProps["churches"][number]["campuses"][number]

const campusAddress = (campus: Campus): string => {
	const { addressLine1, addressLine2, city, countryCode, postalCode, region } = campus.location
	const cityAndRegion = [city, region].filter(Boolean).join(", ")
	const locality = [cityAndRegion, postalCode].filter(Boolean).join(" ")

	return (
		[addressLine1, addressLine2, locality, countryCode].filter(Boolean).join(", ") || campus.name
	)
}

const CampusDetails = ({
	campuses,
}: {
	campuses: ChurchPickerProps["churches"][number]["campuses"]
}) => {
	if (campuses.length >= 3) {
		return (
			<Badge variant="secondary">
				<Localized pluralize str="planning.campusCount" values={{ count: campuses.length }} />
			</Badge>
		)
	}

	return campuses.map((campus) => (
		<span className="flex items-center gap-1 text-sm text-muted-foreground" key={campus.id}>
			<MapPin className="size-4 shrink-0 text-primary" />
			<span className="min-w-0 truncate">
				<ComputedText
					value={
						campuses.length === 1
							? campusAddress(campus)
							: [campus.name, campus.location.city].filter(Boolean).join(" · ")
					}
				/>
			</span>
		</span>
	))
}

const MinistryTeamDetails = ({
	ministries,
}: {
	ministries: ChurchPickerProps["churches"][number]["ministries"]
}) => {
	const teams = ministries.flatMap((ministry) =>
		ministry.teams.map((team) => ({ ...team, ministryName: ministry.name })),
	)

	if (teams.length >= 4) {
		return (
			<Badge variant="secondary">
				<Localized pluralize str="planning.ministryTeamCount" values={{ count: teams.length }} />
			</Badge>
		)
	}

	return teams.map((team) => (
		<Badge key={team.id} variant="secondary">
			<ComputedText value={`${team.ministryName} · ${team.name}`} />
		</Badge>
	))
}

const EventCountLabel = ({ count }: { count: number }) =>
	count === 0 ? (
		<Localized asChild str="planning.noUpcomingEvents">
			<p className="mb-2 text-xs font-extrabold tracking-[0.12em] text-primary uppercase" />
		</Localized>
	) : (
		<Localized asChild pluralize str="planning.upcomingEventCount" values={{ count }}>
			<p className="mb-2 text-xs font-extrabold tracking-[0.12em] text-primary uppercase" />
		</Localized>
	)

export const ChurchPicker = ({
	churches,
	eventCountByChurchId,
	isError,
	isLoading,
}: ChurchPickerProps) => (
	<LocalizationScope name="planning.church-picker">
		<main className="mx-auto max-w-310 px-6 py-12">
			<header className="flex items-start justify-between gap-6">
				<div className="max-w-2xl">
					<h1 className="font-serif text-4xl font-bold tracking-tight md:text-5xl">
						<Localized str="navigation.planning" />
					</h1>
					{churches.length > 0 && (
						<p className="mt-3 text-muted-foreground">
							<Localized str="planning.churchPickerDescription" />
						</p>
					)}
				</div>

				{churches.length > 0 && <ChurchPickerActions />}
			</header>

			{isLoading && (
				<p className="mt-8">
					<Localized str="planning.loadingChurches" />
				</p>
			)}

			{isError && (
				<Alert className="mt-8" variant="destructive">
					<AlertCircle />
					<AlertDescription>
						<Localized str="planning.unableToLoadChurches" />
					</AlertDescription>
				</Alert>
			)}

			{!isLoading && !isError && churches.length === 0 && (
				<Empty className="mt-8 min-h-96 border bg-card">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<Building2 />
						</EmptyMedia>
						<EmptyTitle>
							<Localized str="churchOnboarding.emptyTitle" />
						</EmptyTitle>
						<EmptyDescription>
							<Localized str="churchOnboarding.emptyDescription" />
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<Button asChild>
							<Link to="/app/planning/new">
								<Plus data-icon="inline-start" />
								<Localized str="churchOnboarding.createChurch" />
							</Link>
						</Button>
					</EmptyContent>
				</Empty>
			)}

			<LocalizationScope name="dashboard.church-cards">
				<section className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
					{churches.map((church) => {
						const eventCount = eventCountByChurchId[church.id] ?? 0
						return (
							<Link
								className="group h-96 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-88"
								key={church.id}
								params={{ churchId: church.id }}
								to="/app/planning/$churchId"
							>
								<Card className="h-full gap-4 overflow-hidden border-t-3 border-t-primary py-5 transition-[transform,box-shadow,border-color] group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-lg">
									<CardHeader className="px-5">
										<Avatar className="rounded-xl" size="lg">
											<AvatarImage alt={`${church.name} profile`} src={church.avatarUrl} />
											<AvatarFallback className="rounded-xl">
												<ComputedText value={church.name.slice(0, 1)} />
											</AvatarFallback>
										</Avatar>
										<div className="mt-3">
											<EventCountLabel count={eventCount} />
											<CardTitle className="line-clamp-2 font-serif text-2xl transition-colors group-hover:text-primary">
												<ComputedText value={church.name} />
											</CardTitle>
											<CardDescription className="mt-2 line-clamp-2 leading-6">
												{church.description ? (
													<ComputedText value={church.description} />
												) : (
													<Localized str="planning.churchCardDescription" />
												)}
											</CardDescription>
										</div>
									</CardHeader>
									<CardContent className="flex flex-col gap-4 px-5">
										<div className="flex flex-col gap-2">
											<Separator />
											<CampusDetails campuses={church.campuses} />
										</div>
										<div className="flex flex-col gap-2">
											<Separator />
											<div className="flex flex-wrap gap-2">
												<MinistryTeamDetails ministries={church.ministries} />
											</div>
										</div>
									</CardContent>
								</Card>
							</Link>
						)
					})}
				</section>
			</LocalizationScope>
		</main>
	</LocalizationScope>
)
