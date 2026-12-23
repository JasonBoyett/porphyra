import { Link } from "@tanstack/react-router"
import { ArrowLeftIcon } from "lucide-react"
import { Localized, LocalizationScope } from "@/localization"
import { SeriesContent } from "./series-content"
import type { SeriesDetailsProps } from "./types"

export function SeriesDetails(props: SeriesDetailsProps) {
	const { church, churchId, series, isError, isLoading } = props
	const campus = church?.campuses.find((item) => item.id === series?.campusId)
	return (
		<LocalizationScope name="planning.series">
			<main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-12">
				<Link
					className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
					to="/app/planning/$churchId/events"
					params={{ churchId }}
				>
					<ArrowLeftIcon className="size-4 rtl:rotate-180" aria-hidden="true" />
					<Localized str="series.back" />
				</Link>
				{isLoading ? (
					<p>
						<Localized str="planning.loadingEvents" />
					</p>
				) : isError ? (
					<p role="alert">
						<Localized str="series.loadError" />
					</p>
				) : church && series && campus ? (
					<SeriesContent {...props} church={church} series={series} campus={campus} />
				) : (
					<p>
						<Localized str="series.unavailable" />
					</p>
				)}
			</main>
		</LocalizationScope>
	)
}
