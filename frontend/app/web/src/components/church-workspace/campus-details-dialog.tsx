import { useState, type FormEvent } from "react"

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Localized } from "@/localization"
import { campusInputFromForm } from "./campus-input"
import { CampusDetailsForm } from "./campus-details-form"
import type { ChurchWorkspaceCampus, UpdateCampusInput } from "./types"

type CampusDetailsDialogProps = {
	campuses: ChurchWorkspaceCampus[]
	onClose: () => void
	onSave: (campusId: string, input: UpdateCampusInput) => Promise<void>
}

export const CampusDetailsDialog = ({ campuses, onClose, onSave }: CampusDetailsDialogProps) => {
	const [selectedCampusId, setSelectedCampusId] = useState(campuses[0]?.id ?? "")
	const [isSaving, setIsSaving] = useState(false)
	const [hasError, setHasError] = useState(false)
	const campus = campuses.find((candidate) => candidate.id === selectedCampusId)

	const submit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		if (campus === undefined) return

		setIsSaving(true)
		setHasError(false)
		try {
			await onSave(campus.id, campusInputFromForm(event.currentTarget))
			onClose()
		} catch {
			setHasError(true)
			setIsSaving(false)
		}
	}

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>
						<Localized str="churchWorkspace.campusDialogTitle" />
					</DialogTitle>
					<DialogDescription>
						<Localized str="churchWorkspace.campusDialogDescription" />
					</DialogDescription>
				</DialogHeader>

				{campuses.length > 1 && (
					<Field>
						<FieldLabel htmlFor="workspace-campus-select">
							<Localized str="churchWorkspace.campusSelect" />
						</FieldLabel>
						<NativeSelect
							disabled={isSaving}
							id="workspace-campus-select"
							onChange={(event) => {
								setSelectedCampusId(event.target.value)
								setHasError(false)
							}}
							value={selectedCampusId}
						>
							{campuses.map((candidate) => (
								<NativeSelectOption
									key={candidate.id}
									label={candidate.name}
									value={candidate.id}
								/>
							))}
						</NativeSelect>
					</Field>
				)}

				{campus !== undefined && (
					<CampusDetailsForm
						campus={campus}
						hasError={hasError}
						isSaving={isSaving}
						key={campus.id}
						onCancel={onClose}
						onSubmit={submit}
					/>
				)}
			</DialogContent>
		</Dialog>
	)
}
