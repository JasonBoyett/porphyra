/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { mockOperation as createCampusEvent } from "./createCampusEvent"

export const mockOperation: ApiClientTransport["createCampusEventDraft"] = async (input) => {
	const event = await createCampusEvent(input)
	mockDatabase.campusEvents[event.id].status = "draft"
	return { ...event, status: "draft" }
}
