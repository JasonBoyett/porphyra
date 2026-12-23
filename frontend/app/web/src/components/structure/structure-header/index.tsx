import { Link } from "@tanstack/react-router"

import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { ComputedText } from "@/localization"
import type { StructureHeaderProps } from "./types"

/** The title block shared by the campuses, ministries, teams and team pages. */
export const StructureHeader = ({
	actions,
	churchId,
	churchName,
	description,
	parent,
	title,
}: StructureHeaderProps) => (
	<header className="flex flex-col gap-4">
		<Breadcrumb>
			<BreadcrumbList>
				<BreadcrumbItem>
					<BreadcrumbLink asChild>
						<Link params={{ churchId }} to="/app/planning/$churchId">
							<ComputedText value={churchName} />
						</Link>
					</BreadcrumbLink>
				</BreadcrumbItem>

				{parent && (
					<>
						<BreadcrumbSeparator />
						<BreadcrumbItem>
							<BreadcrumbLink asChild>
								<Link params={{ churchId }} to="/app/planning/$churchId/ministries">
									{parent.label}
								</Link>
							</BreadcrumbLink>
						</BreadcrumbItem>
					</>
				)}

				<BreadcrumbSeparator />
				<BreadcrumbItem>
					<BreadcrumbPage>{title}</BreadcrumbPage>
				</BreadcrumbItem>
			</BreadcrumbList>
		</Breadcrumb>

		<div className="flex flex-wrap items-end justify-between gap-4">
			<div className="min-w-0">
				<h1 className="font-serif text-4xl leading-tight font-bold tracking-tight md:text-5xl">
					{title}
				</h1>
				{description && <p className="mt-3 max-w-2xl text-muted-foreground">{description}</p>}
			</div>
			{actions}
		</div>
	</header>
)
