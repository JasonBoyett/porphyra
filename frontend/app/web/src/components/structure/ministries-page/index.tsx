import { AddNameForm } from "@/components/church-workspace/add-name-form"
import { Card, CardContent } from "@/components/ui/card"
import { Localized, LocalizationScope } from "@/localization"
import { StructureHeader } from "../structure-header"
import { MinistryCard } from "./ministry-card"
import { QuickStart } from "./quick-start"
import type { MinistriesPageProps } from "./types"

/** Ministries and the teams inside them, with creation right on the page. */
export const MinistriesPage = ({ actions, church }: MinistriesPageProps) => (
	<LocalizationScope name="structure-ministries">
		<main className="mx-auto flex max-w-310 flex-col gap-8 px-6 py-12">
			<StructureHeader
				churchId={church.id}
				churchName={church.name}
				description={<Localized str="structure.ministries.description" />}
				title={<Localized str="structure.ministries.title" />}
			/>

			{church.ministries.length === 0 && actions && (
				<QuickStart onCreate={actions.onCreateMinistry} />
			)}

			<section className="grid gap-4 lg:grid-cols-2">
				{church.ministries.map((ministry) => (
					<MinistryCard
						actions={actions}
						churchId={church.id}
						key={ministry.id}
						ministry={ministry}
					/>
				))}

				{actions && (
					<Card className="border-dashed">
						<CardContent className="pt-6">
							<AddNameForm
								errorMessage={<Localized str="structure.nameTaken" />}
								id="structure-new-ministry"
								label={<Localized str="structure.ministries.newName" />}
								onSubmit={actions.onCreateMinistry}
								submitLabel={<Localized str="structure.ministries.add" />}
							/>
						</CardContent>
					</Card>
				)}
			</section>
		</main>
	</LocalizationScope>
)
