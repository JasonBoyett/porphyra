import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog"
import { Localized } from "@/localization"
import { ShiftEditor } from "../shift-editor"
import type { ShiftDraft } from "../shift-editor/types"
import type { ShiftsDialogProps } from "./types"

export function ShiftsDialog({ event, onSave, onClose }: ShiftsDialogProps) {
	const [saving, setSaving] = useState(false)
	const [failed, setFailed] = useState(false)
	const [shifts, setShifts] = useState<ShiftDraft[]>(() =>
		(event.shifts ?? []).map((shift) => ({
			key: shift.id,
			id: shift.id,
			name: shift.name,
			sessionKeys: shift.sessionIds,
			teamIds: shift.teamIds ?? [],
		})),
	)
	const teams = new Map(
		event.ministries.flatMap((ministry) =>
			ministry.teams.map((team) => [team.teamId, { id: team.teamId, name: team.name }]),
		),
	)

	const save = async (next: ShiftDraft[] | null) => {
		setSaving(true)
		setFailed(false)
		try {
			await onSave(
				next?.map((shift) => ({
					id: shift.id,
					name: shift.name.trim(),
					sessionIds: shift.sessionKeys,
					teamIds: shift.teamIds,
				})) ?? null,
			)
			onClose()
		} catch {
			setFailed(true)
			setSaving(false)
		}
	}

	return (
		<Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
				<form
					className="flex flex-col gap-5"
					onSubmit={(submitted: FormEvent) => {
						submitted.preventDefault()
						void save(shifts)
					}}
				>
					<DialogHeader>
						<DialogTitle>
							<Localized str="shifts.title" />
						</DialogTitle>
						<DialogDescription>
							<Localized str="shifts.dateHelp" />
						</DialogDescription>
					</DialogHeader>
					<ShiftEditor
						onChange={setShifts}
						sessions={(event.sessions ?? []).map((session) => ({
							key: session.id,
							name: session.name,
						}))}
						shifts={shifts}
						teams={[...teams.values()]}
					/>
					{failed && (
						<p className="text-sm text-destructive" role="alert">
							<Localized str="shifts.error" />
						</p>
					)}
					<DialogFooter>
						{event.hasOwnShifts && event.sessionTemplateId && (
							<Button
								disabled={saving}
								onClick={() => void save(null)}
								type="button"
								variant="ghost"
							>
								<Localized str="shifts.useTemplate" />
							</Button>
						)}
						<Button disabled={saving} onClick={onClose} type="button" variant="outline">
							<Localized str="planning.cancel" />
						</Button>
						<Button
							disabled={saving || shifts.some((shift) => shift.sessionKeys.length === 0)}
							type="submit"
						>
							<Localized str="planning.save" />
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
