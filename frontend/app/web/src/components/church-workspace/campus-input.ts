import type { ApiOperationInput } from "@porphyra/frontend/api/types"

import type { UpdateCampusInput } from "./types"

export type CreateCampusInput = Omit<ApiOperationInput<"createCampus">, "church_id">

const optionalValue = (value: FormDataEntryValue | null): string | null => {
	const text = String(value ?? "").trim()
	return text === "" ? null : text
}

/** Read the shared campus form into the fields the update endpoint expects. */
export const campusInputFromForm = (form: HTMLFormElement): UpdateCampusInput => {
	const data = new FormData(form)

	return {
		addressLine1: optionalValue(data.get("addressLine1")),
		addressLine2: optionalValue(data.get("addressLine2")),
		city: optionalValue(data.get("city")),
		countryCode: optionalValue(data.get("countryCode"))?.toUpperCase() ?? null,
		name: String(data.get("name")).trim(),
		postalCode: optionalValue(data.get("postalCode")),
		region: optionalValue(data.get("region")),
		timeZone: String(data.get("timeZone")).trim(),
	}
}

/** The same form, shaped for creating a campus instead of editing one. */
export const createCampusInputFromForm = (form: HTMLFormElement): CreateCampusInput => {
	const fields = campusInputFromForm(form)

	return {
		address: {
			addressLine1: fields.addressLine1,
			addressLine2: fields.addressLine2,
			city: fields.city,
			countryCode: fields.countryCode,
			postalCode: fields.postalCode,
			region: fields.region,
		},
		campusType: "physical",
		name: fields.name ?? "",
		recurringServices: [],
		timeZone: fields.timeZone ?? "",
	}
}
