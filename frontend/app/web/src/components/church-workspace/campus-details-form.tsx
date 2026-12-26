import { useState, type FormEvent } from "react"
import { AlertCircle } from "lucide-react"

import { isValidTimeZone } from "@/components/church-onboarding/multi-campus-editor/model"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DialogFooter } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Localized } from "@/localization"
import type { ChurchWorkspaceCampus } from "./types"

type CampusDetailsFormProps = {
	campus: ChurchWorkspaceCampus
	hasError: boolean
	isSaving: boolean
	onCancel: () => void
	onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>
}

export const CampusDetailsForm = ({
	campus,
	hasError,
	isSaving,
	onCancel,
	onSubmit,
}: CampusDetailsFormProps) => {
	const [timeZone, setTimeZone] = useState(campus.location.timeZone)
	const timeZoneIsInvalid = !isValidTimeZone(timeZone)
	const { location } = campus

	return (
		<form className="flex flex-col gap-6" onSubmit={onSubmit}>
			<FieldGroup>
				<Field>
					<FieldLabel htmlFor="workspace-campus-name">
						<Localized str="churchOnboarding.campusName" />
					</FieldLabel>
					<Input
						defaultValue={campus.name}
						id="workspace-campus-name"
						maxLength={200}
						name="name"
						required
					/>
				</Field>

				<Field data-invalid={timeZoneIsInvalid}>
					<FieldLabel htmlFor="workspace-campus-time-zone">
						<Localized str="churchOnboarding.timeZone" />
					</FieldLabel>
					<Input
						aria-invalid={timeZoneIsInvalid}
						id="workspace-campus-time-zone"
						name="timeZone"
						onChange={(event) => setTimeZone(event.target.value)}
						required
						value={timeZone}
					/>
					{timeZoneIsInvalid && (
						<FieldError>
							<Localized str="churchWorkspace.timeZoneInvalid" />
						</FieldError>
					)}
				</Field>

				<Field>
					<FieldLabel htmlFor="workspace-campus-address-line-1">
						<Localized str="churchOnboarding.addressLine1" />
					</FieldLabel>
					<Input
						defaultValue={location.addressLine1 ?? ""}
						id="workspace-campus-address-line-1"
						name="addressLine1"
					/>
				</Field>

				<Field>
					<FieldLabel htmlFor="workspace-campus-address-line-2">
						<Localized str="churchOnboarding.addressLine2" />
					</FieldLabel>
					<Input
						defaultValue={location.addressLine2 ?? ""}
						id="workspace-campus-address-line-2"
						name="addressLine2"
					/>
				</Field>

				<div className="grid gap-4 sm:grid-cols-2">
					<Field>
						<FieldLabel htmlFor="workspace-campus-city">
							<Localized str="churchOnboarding.city" />
						</FieldLabel>
						<Input defaultValue={location.city ?? ""} id="workspace-campus-city" name="city" />
					</Field>

					<Field>
						<FieldLabel htmlFor="workspace-campus-region">
							<Localized str="churchOnboarding.region" />
						</FieldLabel>
						<Input
							defaultValue={location.region ?? ""}
							id="workspace-campus-region"
							name="region"
						/>
					</Field>

					<Field>
						<FieldLabel htmlFor="workspace-campus-postal-code">
							<Localized str="churchOnboarding.postalCode" />
						</FieldLabel>
						<Input
							defaultValue={location.postalCode ?? ""}
							id="workspace-campus-postal-code"
							name="postalCode"
						/>
					</Field>

					<Field>
						<FieldLabel htmlFor="workspace-campus-country-code">
							<Localized str="churchOnboarding.countryCode" />
						</FieldLabel>
						<Input
							defaultValue={location.countryCode ?? ""}
							id="workspace-campus-country-code"
							maxLength={2}
							minLength={2}
							name="countryCode"
							placeholder="US"
						/>
					</Field>
				</div>
			</FieldGroup>

			{hasError && (
				<Alert variant="destructive">
					<AlertCircle />
					<AlertDescription>
						<Localized str="churchWorkspace.unableToSaveCampus" />
					</AlertDescription>
				</Alert>
			)}

			<DialogFooter>
				<Button disabled={isSaving} onClick={onCancel} type="button" variant="outline">
					<Localized str="churchWorkspace.cancel" />
				</Button>
				<Button disabled={isSaving || timeZoneIsInvalid} type="submit">
					<Localized str={isSaving ? "churchWorkspace.saving" : "churchWorkspace.saveChanges"} />
				</Button>
			</DialogFooter>
		</form>
	)
}
