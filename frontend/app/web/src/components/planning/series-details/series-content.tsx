import { SessionTemplate } from "../session-template"
import { Link } from "@tanstack/react-router"
import { RepeatIcon } from "lucide-react"
import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { calendarRule } from "@/lib/recurrence"
import { ComputedText, Localized, useTranslation } from "@/localization"
import { AudienceBadge } from "../audience-badge"
import { SeriesEditor } from "../series-editor"
import { SeriesReminders } from "../series-reminders"
import type { SeriesContentProps } from "./types"

export function SeriesContent({
	templateActions,
	churchWide,
	church,
	campus,
	series,
	events,
	volunteers,
	onSaveSeries,
	onEditSeries,
	onSyncEvent,
	onSaveOccurrence,
	occurrence,
	onCloseOccurrence,
}: SeriesContentProps) {
	const { activeLocale } = useTranslation()
	// Arriving with a target date opens that date's plan straight away.
	const [editor, setEditor] = useState<{ origin?: string } | null>(() =>
		occurrence ? { origin: occurrence } : null,
	)
	const dateFormat = new Intl.DateTimeFormat(activeLocale, {
		dateStyle: "full",
		timeStyle: "short",
		timeZone: series.timeZone,
	})
	const dates = [
		...events.map((event) => ({ startsAt: event.startsAt, event })),
		...series.upcoming.map((startsAt) => ({ startsAt, event: null })),
	].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
	const templateHasTeams = templateActions?.templates
		.find((template) => template.id === series.sessionTemplateId)
		?.sessions.some((slot) => slot.teams?.length)
	const teams = church.ministries.flatMap((ministry) =>
		ministry.teams.map((team) => ({ ...team, ministry: ministry.name })),
	)
	return (
		<>
			<header className="flex flex-wrap items-start justify-between gap-5 border-b pb-8">
				<div className="flex flex-col gap-3">
					<h1 className="font-serif text-4xl font-bold">
						<ComputedText value={series.title} />
					</h1>
					<div className="flex flex-wrap items-center gap-2">
						<RepeatIcon className="size-4 text-primary" aria-hidden="true" />
						<ComputedText
							value={`${calendarRule(series).toText()} · ${series.startsAt.slice(0, 5)} · ${campus.name} · ${series.timeZone}`}
						/>
						{series.durationMinutes && (
							<Badge variant="secondary">
								<Localized
									str="series.durationLabel"
									values={{ minutes: series.durationMinutes }}
								/>
							</Badge>
						)}
						<AudienceBadge series={series} />
						{!series.isActive && (
							<Badge variant="outline">
								<Localized str="series.paused" />
							</Badge>
						)}
					</div>
					{series.description && (
						<p className="max-w-prose text-muted-foreground">
							<ComputedText value={series.description} />
						</p>
					)}
				</div>
				<Button onClick={() => setEditor({})}>
					<Localized str="series.edit" />
				</Button>
			</header>
			{templateActions && <SessionTemplate series={series} church={church} {...templateActions} />}
			<SeriesReminders
				church={church}
				series={[series]}
				onPlan={(_, origin) => setEditor({ origin })}
			/>
			<div className="grid items-start gap-8 lg:grid-cols-[1.6fr_1fr]">
				<section>
					<h2 className="font-serif text-2xl font-bold">
						<Localized str="series.preview" />
					</h2>
					{!dates.length && (
						<p className="mt-4 text-muted-foreground">
							<Localized str={series.nextVisibilityAt ? "series.windowEmpty" : "series.none"} />
						</p>
					)}
					<ul className="divide-y">
						{dates.map(({ startsAt, event }) => (
							<li
								key={event?.id ?? startsAt}
								className="flex flex-wrap items-center justify-between gap-3 py-4"
							>
								<div className="flex flex-col gap-1">
									<time dateTime={startsAt}>
										<ComputedText value={dateFormat.format(new Date(startsAt))} />
									</time>
									{event?.seriesRevision != null && event.seriesRevision < series.revision && (
										<span className="flex items-center gap-2">
											<Badge variant="outline">
												<Localized str="series.changesAvailable" />
											</Badge>
											<Button
												onClick={() =>
													void onSyncEvent({
														series_id: series.id,
														event_id: event.id,
														expectedRevision: series.revision,
													})
												}
												size="sm"
												variant="ghost"
											>
												<Localized str="series.sync" />
											</Button>
										</span>
									)}
									{event && event.title !== series.title && (
										<small>
											<ComputedText value={event.title} />
										</small>
									)}
								</div>
								{event ? (
									<Button asChild variant="secondary">
										<Link
											params={{ churchId: church.id, eventId: event.id }}
											to={
												event.status === "draft"
													? "/app/planning/$churchId/events/$eventId/setup"
													: "/app/planning/$churchId/events/$eventId"
											}
											search={event.status === "draft" ? { step: "details" } : undefined}
										>
											<Localized
												str={event.status === "draft" ? "planning.draft" : "planning.openEvent"}
											/>
										</Link>
									</Button>
								) : (
									<Button variant="outline" onClick={() => setEditor({ origin: startsAt })}>
										<Localized str="series.customize" />
									</Button>
								)}
							</li>
						))}
					</ul>
				</section>
				<Card>
					<CardHeader>
						<CardTitle className="font-serif text-2xl">
							<Localized str="series.teams" />
						</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-5">
						{!series.teams.length && (
							<p>
								<Localized str={templateHasTeams ? "series.teamsInTemplate" : "series.noTeams"} />
							</p>
						)}
						{series.teams.map((item) => {
							const team = teams.find((t) => t.id === item.teamId)
							if (!team) return null
							return (
								<section key={team.id} className="flex flex-col gap-2">
									<h3 className="font-semibold">
										<ComputedText value={`${team.ministry} · ${team.name}`} />
									</h3>
									{Object.entries(item.roles).map(([name, role]) => (
										<div key={name} className="flex justify-between gap-3 text-sm">
											<ComputedText value={name} />
											<Badge variant="secondary">
												<ComputedText value={role.count} />
											</Badge>
										</div>
									))}
									{item.notes?.map((note, index) => (
										<p className="text-sm text-muted-foreground" key={index}>
											<ComputedText value={note} />
										</p>
									))}
								</section>
							)
						})}
					</CardContent>
				</Card>
			</div>
			{editor && (
				<SeriesEditor
					church={church}
					campuses={[campus]}
					churchWide={churchWide}
					teamTemplates={templateActions?.teamTemplates}
					series={series}
					onSave={onSaveSeries}
					edit={{ onEdit: onEditSeries, onSync: onSyncEvent }}
					onClose={() => {
						setEditor(null)
						if (occurrence) onCloseOccurrence?.()
					}}
					occurrence={
						editor.origin
							? { origin: editor.origin, volunteers, onSave: onSaveOccurrence }
							: undefined
					}
				/>
			)}
		</>
	)
}
