import { useState, type FormEvent } from "react"
import { Plus } from "lucide-react"

import { createCampusInputFromForm } from "@/components/church-workspace/campus-input"
import { CampusDetailsForm } from "@/components/church-workspace/campus-details-form"
import type { ChurchWorkspaceCampus } from "@/components/church-workspace/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Localized } from "@/localization"
import type { CampusesPageActions } from "./types"

const blankCampus = (): ChurchWorkspaceCampus => ({
	avatarUrl: "",
	campusType: "physical",
	id: "new-campus",
	isPrimary: false,
	location: {
		addressLine1: null,
		addressLine2: null,
		city: null,
		countryCode: null,
		postalCode: null,
		region: null,
		timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
	},
	name: "",
})

/** A collapsed call to action that opens the campus form right on the page. */
export const AddCampusCard = ({ onCreate }: { onCreate: CampusesPageActions["onCreate"] }) => {
	const [isOpen, setIsOpen] = useState(false)
	const [isSaving, setIsSaving] = useState(false)
	const [hasError, setHasError] = useState(false)

	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		const form = event.currentTarget
		setIsSaving(true)
		setHasError(false)
		try {
			await onCreate(createCampusInputFromForm(form))
			setIsOpen(false)
		} catch {
			setHasError(true)
		} finally {
			setIsSaving(false)
		}
	}

	if (!isOpen) {
		return (
			<button
				className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-muted-foreground transition-colors hover:border-primary hover:text-primary"
				onClick={() => setIsOpen(true)}
				type="button"
			>
				<Plus />
				<span className="font-semibold">
					<Localized str="structure.campuses.add" />
				</span>
			</button>
		)
	}

	return (
		<Card className="md:col-span-2">
			<CardHeader>
				<CardTitle className="font-serif text-xl">
					<Localized str="structure.campuses.add" />
				</CardTitle>
				<CardDescription>
					<Localized str="structure.campuses.addDescription" />
				</CardDescription>
			</CardHeader>
			<CardContent>
				<CampusDetailsForm
					campus={blankCampus()}
					hasError={hasError}
					isSaving={isSaving}
					onCancel={() => setIsOpen(false)}
					onSubmit={submit}
				/>
			</CardContent>
		</Card>
	)
}
