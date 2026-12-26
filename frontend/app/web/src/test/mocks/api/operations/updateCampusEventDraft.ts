/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Edit this stub to provide mock behavior. Future API generation preserves edits.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { updateEvent } from "../update-event"

export const mockOperation: ApiClientTransport["updateCampusEventDraft"] = async (input) =>
	updateEvent(input, "draft")
