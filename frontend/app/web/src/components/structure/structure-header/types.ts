import type { ReactNode } from "react"

export type StructureHeaderProps = {
	actions?: ReactNode
	churchId: string
	churchName: string
	description?: ReactNode
	/** The ministries page this page lives under, shown as a middle breadcrumb. */
	parent?: { label: ReactNode }
	title: ReactNode
}
