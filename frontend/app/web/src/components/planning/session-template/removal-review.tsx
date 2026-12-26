import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Localized, useTranslation } from "@/localization"
import type { RemovalReviewProps } from "./types"

/** Saved dates still holding a session that is being removed from the template. */
export function RemovalReview({ usage, names }: RemovalReviewProps) {
	const { activeLocale } = useTranslation()
	if (!usage.length) return null
	return (
		<FieldSet className="gap-3">
			<FieldLegend>
				<Localized str="templates.removeTitle" />
			</FieldLegend>
			<p className="text-sm text-muted-foreground">
				<Localized str="templates.removeHelp" />
			</p>
			{usage.map((item) => (
				<Field key={item.sessionId} orientation="horizontal">
					<Checkbox
						id={"remove-" + item.sessionId}
						name={item.hasPeople ? "cancel-scheduled" : "remove"}
						value={item.sessionId}
					/>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor={"remove-" + item.sessionId}>
							<Localized
								str="templates.removeChoice"
								values={{
									session: names[item.templateSessionId] ?? "",
									event: item.eventTitle,
									campus: item.campusName,
									when: new Intl.DateTimeFormat(activeLocale, {
										dateStyle: "medium",
										timeStyle: "short",
										timeZone: item.timeZone,
									}).format(new Date(item.startsAt)),
								}}
							/>
						</FieldLabel>
						{item.hasPeople && (
							<span className="text-sm text-destructive">
								<Localized str="templates.removeScheduled" />
							</span>
						)}
					</div>
				</Field>
			))}
		</FieldSet>
	)
}
