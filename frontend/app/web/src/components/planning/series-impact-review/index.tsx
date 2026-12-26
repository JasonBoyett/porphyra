import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { ComputedText, Localized, useTranslation } from "@/localization"
import type { SeriesImpactReviewProps } from "../series-editor/types"

type RowState = "pending" | "syncing" | "synced" | "skipped" | "failed"

/** Lets a planner decide, per upcoming plan, how a series change applies. */
export function SeriesImpactReview({
	events,
	seriesId,
	revision,
	onSync,
	onClose,
}: SeriesImpactReviewProps) {
	const { activeLocale } = useTranslation()
	const [states, setStates] = useState<Record<string, RowState>>({})
	const stateOf = (id: string): RowState => states[id] ?? "pending"
	const setState = (id: string, state: RowState) =>
		setStates((current) => ({ ...current, [id]: state }))

	const sync = async (eventId: string) => {
		setState(eventId, "syncing")
		try {
			await onSync({ series_id: seriesId, event_id: eventId, expectedRevision: revision })
			setState(eventId, "synced")
		} catch {
			setState(eventId, "failed")
		}
	}

	const syncAll = async () => {
		for (const event of events) {
			if (stateOf(event.id) === "pending" || stateOf(event.id) === "failed") {
				await sync(event.id)
			}
		}
	}

	const isBusy = events.some((event) => stateOf(event.id) === "syncing")
	const unresolved = events.filter((event) => ["pending", "failed"].includes(stateOf(event.id)))

	return (
		<Dialog open onOpenChange={(open) => !open && !isBusy && onClose()}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>
						<Localized pluralize str="series.impactTitle" values={{ count: events.length }} />
					</DialogTitle>
					<DialogDescription>
						<Localized str="series.impactDescription" />
					</DialogDescription>
				</DialogHeader>

				<ul className="divide-y">
					{events.map((event) => {
						const state = stateOf(event.id)
						const when = new Intl.DateTimeFormat(activeLocale, {
							dateStyle: "medium",
							timeStyle: "short",
							timeZone: event.timeZone,
						}).format(new Date(event.startsAt))
						return (
							<li className="flex flex-wrap items-center justify-between gap-3 py-3" key={event.id}>
								<div className="flex min-w-0 flex-col gap-1">
									<span className="font-medium">
										<ComputedText value={event.title} />
									</span>
									<span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
										<time dateTime={event.startsAt}>
											<ComputedText value={when} />
										</time>
										<Badge variant="secondary">
											<Localized
												str={
													event.status === "draft"
														? "planning.draft"
														: event.isFullyStaffed
															? "planning.ready"
															: "planning.needsVolunteers"
												}
											/>
										</Badge>
									</span>
								</div>

								{state === "synced" || state === "skipped" ? (
									<Badge variant="outline">
										<Localized str={state === "synced" ? "series.synced" : "series.skipped"} />
									</Badge>
								) : (
									<div className="flex flex-wrap items-center gap-2">
										{state === "failed" && (
											<span className="text-sm text-destructive" role="alert">
												<Localized str="series.syncFailed" />
											</span>
										)}
										<Button
											disabled={state === "syncing"}
											onClick={() => void sync(event.id)}
											size="sm"
										>
											<Localized str="series.sync" />
										</Button>
										<Button asChild size="sm" variant="outline">
											<Link
												params={{ churchId: event.churchId, eventId: event.id }}
												search={event.status === "draft" ? { step: "details" } : undefined}
												to={
													event.status === "draft"
														? "/app/planning/$churchId/events/$eventId/setup"
														: "/app/planning/$churchId/events/$eventId"
												}
											>
												<Localized str="series.editPlan" />
											</Link>
										</Button>
										<Button
											disabled={state === "syncing"}
											onClick={() => setState(event.id, "skipped")}
											size="sm"
											variant="ghost"
										>
											<Localized str="series.skip" />
										</Button>
									</div>
								)}
							</li>
						)
					})}
				</ul>

				<DialogFooter className="flex-wrap">
					{unresolved.length > 0 && (
						<>
							<Button disabled={isBusy} onClick={onClose} variant="outline">
								<Localized str="series.skipAll" />
							</Button>
							<Button disabled={isBusy} onClick={() => void syncAll()}>
								<Localized str="series.syncAll" />
							</Button>
						</>
					)}
					{unresolved.length === 0 && (
						<Button disabled={isBusy} onClick={onClose}>
							<Localized str="series.done" />
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
