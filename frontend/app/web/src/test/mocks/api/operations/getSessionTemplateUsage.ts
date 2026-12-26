import type { ApiClientTransport } from "@/api/client-types"
import { mockDatabase } from "../database"
import { templateUsage } from "../template-sync"
import { mockOperation as permissions } from "./getChurchPermissions"

export const mockOperation: ApiClientTransport["getSessionTemplateUsage"] = async (input) => {
	const access = await permissions({ church_id: input.church_id })
	if (!access.permissions.includes("events.manage")) throw new Error("Cannot edit shared templates")
	const template = mockDatabase.sessionTemplates[input.church_id]?.[input.template_id]
	if (!template) throw new Error("Template unavailable")
	return templateUsage(template)
}
