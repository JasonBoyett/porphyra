import { useState, type FormEvent } from "react"

import { campusInputFromForm } from "@/components/church-workspace/campus-input"
import { CampusDetailsForm } from "@/components/church-workspace/campus-details-form"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ComputedText, Localized } from "@/localization"
import { CampusAvatar } from "../campus-avatar"
import { DeleteConfirmation } from "../delete-confirmation"
import type { CampusCardProps } from "./types"

type Mode = "view" | "edit" | "delete"

/** One campus: its details at a glance, with editing and removal in place. */
export const CampusCard = ({ actions, campus }: CampusCardProps) => {
	const [mode, setMode] = useState<Mode>("view")
	const [isSaving, setIsSaving] = useState(false)
	const [hasError, setHasError] = useState(false)
	const { location } = campus
	const place = [location.city, location.region].filter(Boolean).join(", ")

	const save = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		if (actions === undefined) return
		setIsSaving(true)
		setHasError(false)
		try {
			await actions.onUpdate(campus.id, campusInputFromForm(event.currentTarget))
			setMode("view")
		} catch {
			setHasError(true)
		} finally {
			setIsSaving(false)
		}
	}

	return (
		<Card>
			<CardContent className="flex flex-col gap-4 pt-6">
				<div className="flex items-start gap-3">
					<CampusAvatar src={campus.avatarUrl} />
					<div className="min-w-0 flex-1">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="font-serif text-xl font-bold">
								<ComputedText value={campus.name} />
							</h2>
							{campus.isPrimary && (
								<Badge>
									<Localized str="structure.campuses.primary" />
								</Badge>
							)}
							<Badge variant="secondary">
								<Localized str={`structure.campuses.type.${campus.campusType}`} />
							</Badge>
						</div>
						<p className="mt-1 text-sm text-muted-foreground">
							<ComputedText value={place || location.timeZone} />
						</p>
						{place && (
							<p className="text-sm text-muted-foreground">
								<ComputedText value={location.timeZone} />
							</p>
						)}
					</div>
				</div>

				{mode === "edit" && (
					<CampusDetailsForm
						campus={campus}
						hasError={hasError}
						isSaving={isSaving}
						onCancel={() => setMode("view")}
						onSubmit={save}
					/>
				)}

				{mode === "delete" && actions && (
					<DeleteConfirmation
						blockedMessage={<Localized str="structure.deleteBlocked" />}
						name={campus.name}
						onCancel={() => setMode("view")}
						onConfirm={() => actions.onDelete(campus.id)}
					/>
				)}

				{mode === "view" && actions && (
					<div className="flex flex-wrap gap-2">
						<Button onClick={() => setMode("edit")} size="sm" variant="outline">
							<Localized str="structure.campuses.edit" />
						</Button>
						{!campus.isPrimary && (
							<Button
								onClick={() => void actions.onMakePrimary(campus.id)}
								size="sm"
								variant="outline"
							>
								<Localized str="structure.campuses.makePrimary" />
							</Button>
						)}
						<Button onClick={() => setMode("delete")} size="sm" variant="ghost">
							<Localized str="structure.delete" />
						</Button>
					</div>
				)}
			</CardContent>
		</Card>
	)
}
