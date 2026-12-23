import { Localized, LocalizationScope } from "@/localization"
import { StructureHeader } from "../structure-header"
import { AddCampusCard } from "./add-campus-card"
import { CampusCard } from "./campus-card"
import type { CampusesPageProps } from "./types"

/** Every campus of a church, with the tools to add and maintain them. */
export const CampusesPage = ({ actions, church }: CampusesPageProps) => (
	<LocalizationScope name="structure-campuses">
		<main className="mx-auto flex max-w-310 flex-col gap-8 px-6 py-12">
			<StructureHeader
				churchId={church.id}
				churchName={church.name}
				description={<Localized str="structure.campuses.description" />}
				title={<Localized str="structure.campuses.title" />}
			/>

			<section className="grid gap-4 md:grid-cols-2">
				{church.campuses.map((campus) => (
					<CampusCard actions={actions} campus={campus} key={campus.id} />
				))}
				{actions && <AddCampusCard onCreate={actions.onCreate} />}
			</section>
		</main>
	</LocalizationScope>
)
