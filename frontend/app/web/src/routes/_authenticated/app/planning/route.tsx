import { createFileRoute, Outlet } from "@tanstack/react-router"
import { TooltipProvider } from "@/components/ui/tooltip"

export const Route = createFileRoute("/_authenticated/app/planning")({
	component: () => (
		<TooltipProvider delayDuration={300}>
			<Outlet />
		</TooltipProvider>
	),
})
