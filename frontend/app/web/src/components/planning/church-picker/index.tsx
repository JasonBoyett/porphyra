import { Link } from "@tanstack/react-router"
import { ArrowRight, Building2, MapPin } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ComputedText, Localized, LocalizationScope } from "@/localization"
import type { ChurchPickerProps } from "./types"

export const ChurchPicker = ({ churches, hasNoEvents, isError, isLoading }: ChurchPickerProps) => (
	<LocalizationScope name="planning.church-picker">
		<main className="mx-auto max-w-5xl px-6 py-12">
			<header className="max-w-2xl">
				<p className="mb-2 text-xs font-extrabold tracking-[0.12em] text-primary uppercase">
					<Localized str="planning.churchPickerEyebrow" />
				</p>
				<h1 className="font-serif text-4xl font-bold tracking-tight md:text-5xl">
					<Localized str="navigation.planning" />
				</h1>
				<p className="mt-3 text-muted-foreground">
					<Localized str="planning.churchPickerDescription" />
				</p>
			</header>

			{isLoading && (
				<p className="mt-8">
					<Localized str="planning.loadingChurches" />
				</p>
			)}

			{isError && (
				<Alert className="mt-8" variant="destructive">
					<Building2 />
					<AlertDescription>
						<Localized str="planning.unableToLoadChurches" />
					</AlertDescription>
				</Alert>
			)}

			{hasNoEvents && (
				<Alert className="mt-8">
					<AlertDescription>
						<Localized str="planning.noEvents" />
					</AlertDescription>
				</Alert>
			)}

			<section className="mt-8 grid gap-5 sm:grid-cols-2">
				{churches.map((church) => (
					<Link
						className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
						key={church.id}
						params={{ churchId: church.id }}
						to="/app/planning/churches/$churchId"
					>
						<Card className="h-full gap-5 overflow-hidden border-t-3 border-t-primary py-5 transition-[transform,box-shadow,border-color] group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-lg">
							<CardHeader className="grid grid-cols-[auto_1fr_auto] items-center gap-4 px-5">
								<Avatar className="size-14 rounded-xl">
									<AvatarImage alt={`${church.name} profile`} src={church.avatarUrl} />
									<AvatarFallback className="rounded-xl font-serif text-lg">
										<ComputedText value={church.name.slice(0, 1)} />
									</AvatarFallback>
								</Avatar>
								<div className="min-w-0">
									<CardTitle className="font-serif text-2xl transition-colors group-hover:text-primary">
										<ComputedText value={church.name} />
									</CardTitle>
									<CardDescription className="mt-1 line-clamp-2">
										{church.description ? (
											<ComputedText value={church.description} />
										) : (
											<Localized str="planning.churchCardDescription" />
										)}
									</CardDescription>
								</div>
								<div className="rounded-full bg-primary/10 p-2 text-primary transition-transform group-hover:translate-x-1">
									<ArrowRight />
								</div>
							</CardHeader>

							<CardContent className="px-5">
								<Separator className="mb-4" />
								<div className="flex items-start gap-2 text-sm text-muted-foreground">
									<MapPin className="mt-0.5 shrink-0 text-primary" />
									<ComputedText value={church.campuses.map((campus) => campus.name).join(" · ")} />
								</div>
							</CardContent>

							<CardFooter className="flex-wrap justify-between gap-3 px-5">
								<div className="flex flex-wrap gap-2">
									<Badge variant="secondary">
										<Localized
											pluralize
											str="planning.campusCount"
											values={{ count: church.campuses.length }}
										/>
									</Badge>
									<Badge variant="outline">
										<Localized
											pluralize
											str="planning.ministryCount"
											values={{ count: church.ministries.length }}
										/>
									</Badge>
								</div>
								<span className="text-sm font-semibold text-primary">
									<Localized str="planning.openChurch" />
								</span>
							</CardFooter>
						</Card>
					</Link>
				))}
			</section>
		</main>
	</LocalizationScope>
)
