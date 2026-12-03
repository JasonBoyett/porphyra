import { Card } from "@/components/ui/card"
import { cn } from "cn"
import { ComputedText, useTranslation } from "@/localization"
import type { DatedCardProps } from "./types"

export const DatedCard = ({
	children,
	className,
	dateTime,
	timeZone,
	...props
}: DatedCardProps) => {
	const { activeLocale } = useTranslation()
	const date = new Date(dateTime)
	const month = new Intl.DateTimeFormat(activeLocale, {
		month: "short",
		timeZone,
	}).format(date)
	const day = new Intl.DateTimeFormat(activeLocale, {
		day: "numeric",
		timeZone,
	}).format(date)
	const dateLabel = new Intl.DateTimeFormat(activeLocale, {
		dateStyle: "full",
		timeZone,
	}).format(date)

	return (
		<Card
			className={cn(
				"grid grid-cols-[7.25rem_minmax(0,1fr)] gap-0 overflow-hidden py-0 max-sm:grid-cols-1",
				className,
			)}
			{...props}
		>
			<time
				aria-label={dateLabel}
				className="flex flex-col items-center justify-center border-e bg-primary/8 p-5 max-sm:flex-row max-sm:justify-start max-sm:gap-2 max-sm:border-e-0 max-sm:border-b max-sm:px-5 max-sm:py-3"
				dateTime={date.toISOString()}
			>
				<span className="font-medium text-primary text-sm">
					<ComputedText value={month} />
				</span>
				<strong className="font-serif text-4xl leading-none max-sm:text-xl">
					<ComputedText value={day} />
				</strong>
			</time>
			<div className="min-w-0">{children}</div>
		</Card>
	)
}
