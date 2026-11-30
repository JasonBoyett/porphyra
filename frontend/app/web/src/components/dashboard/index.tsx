import { Link } from "@tanstack/react-router"
import { ArrowRight, CalendarDays, HeartHandshake, MonitorSmartphone } from "lucide-react"

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Localized, LocalizationScope } from "@/localization"
import type { DashboardProps } from "./types"

const applicationAreas = [
	{
		description: "dashboard.planningDescription",
		icon: CalendarDays,
		title: "navigation.planning",
		to: "/app/planning",
	},
	{
		description: "dashboard.volunteerDescription",
		icon: HeartHandshake,
		title: "navigation.volunteer",
		to: "/app/volunteers",
	},
	{
		description: "dashboard.kioskDescription",
		icon: MonitorSmartphone,
		title: "navigation.kiosk",
		to: "/app/kiosk",
	},
] as const

export const Dashboard = ({ viewerName }: DashboardProps) => (
	<LocalizationScope name="dashboard">
		<main className="mx-auto max-w-310 px-6 py-12">
			<header className="max-w-3xl">
				<p className="mb-3 text-sm font-semibold text-primary">
					<Localized str="dashboard.greeting" values={{ name: viewerName ?? "friend" }} />
				</p>
				<h1 className="font-serif text-5xl leading-[0.96] font-bold tracking-[-0.045em] md:text-7xl">
					<Localized str="dashboard.title" />
				</h1>
				<p className="mt-5 max-w-162 text-lg text-muted-foreground">
					<Localized str="dashboard.description" />
				</p>
			</header>

			<section className="mt-10 grid gap-4 md:grid-cols-3">
				{applicationAreas.map(({ description, icon: Icon, title, to }) => (
					<Link
						className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
						key={to}
						to={to}
					>
						<Card className="h-full py-0 transition-[transform,box-shadow,border-color] group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-lg">
							<CardHeader className="grid h-full grid-cols-[1fr_auto] gap-x-6 gap-y-5 p-6">
								<div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
									<Icon className="size-5" />
								</div>
								<ArrowRight className="self-center text-primary/70 transition-transform group-hover:translate-x-1" />
								<div className="col-span-2">
									<CardTitle className="font-serif text-3xl">
										<Localized str={title} />
									</CardTitle>
									<CardDescription className="mt-2 text-base leading-6">
										<Localized str={description} />
									</CardDescription>
								</div>
							</CardHeader>
						</Card>
					</Link>
				))}
			</section>
		</main>
	</LocalizationScope>
)
