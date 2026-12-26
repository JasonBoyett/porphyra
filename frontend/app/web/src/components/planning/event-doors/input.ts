import type { ApiOperationInput } from "@porphyra/frontend/api/types"

type DoorInput = Pick<ApiOperationInput<"updateCampusEvent">, "buildingOpensAt" | "publicDoorsAt">

export function doorsFromForm(data: FormData): DoorInput {
	const building = String(data.get("buildingOpensAt") ?? "")
	const doors = String(data.get("publicDoorsAt") ?? "")
	return {
		buildingOpensAt: building ? { local: building } : null,
		publicDoorsAt: doors ? { local: doors } : null,
	}
}
