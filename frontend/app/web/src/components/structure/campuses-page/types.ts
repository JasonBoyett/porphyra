import type {
	ChurchWorkspaceCampus,
	ChurchWorkspaceChurch,
} from "@/components/church-workspace/types"
import type { CreateCampusInput } from "@/components/church-workspace/campus-input"
import type { UpdateCampusInput } from "@/components/church-workspace/types"

/** Defined only when the viewer may change the church's structure. */
export type CampusesPageActions = {
	onCreate: (input: CreateCampusInput) => Promise<void>
	onDelete: (campusId: string) => Promise<void>
	onMakePrimary: (campusId: string) => Promise<void>
	onUpdate: (campusId: string, input: UpdateCampusInput) => Promise<void>
}

export type CampusesPageProps = {
	actions?: CampusesPageActions
	church: ChurchWorkspaceChurch
}

export type CampusCardProps = {
	actions?: CampusesPageActions
	campus: ChurchWorkspaceCampus
}
