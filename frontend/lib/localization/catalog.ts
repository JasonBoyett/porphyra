export type PresentationOverride = Readonly<{
	backgroundColor?: string;
	color?: string;
	fontSize?: string;
	fontStyle?: "italic" | "normal";
	fontWeight?: number | string;
	textDecoration?: string;
}>;

export type PluralizedTranslation = Readonly<{
	plural: string;
	singular: string;
}>;

export type Translation = string | PluralizedTranslation;

export type ContextualOverride = Readonly<{
	presentation?: PresentationOverride;
	text?: Translation;
}>;

export type LocaleCatalog = Readonly<Record<string, Translation>>;

export type TranslationCatalog = Readonly<{
	contextual?: Readonly<
		Record<string, Readonly<Record<string, ContextualOverride>>>
	>;
	locales: Readonly<Record<string, LocaleCatalog>>;
	sourceLocale: string;
}>;

export type TranslationValues = Readonly<Record<string, string | number>>;

export const interpolate = (
	template: string,
	values?: TranslationValues,
): string =>
	template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
		values?.[name] === undefined ? placeholder : String(values[name]),
	);

export const resolvePluralizedTranslation = (
	translation: Translation,
	{
		pluralize = false,
		values,
	}: Readonly<{ pluralize?: boolean; values?: TranslationValues }> = {},
): string => {
	if (typeof translation === "string") return translation;
	return pluralize && values?.count !== 1
		? translation.plural
		: translation.singular;
};

/**
 * The application catalog is intentionally data-only. React applications inject it
 * through their TranslationProvider rather than importing it from localized views.
 */
export const porphyraCatalog = {
	sourceLocale: "en",
	locales: {
		en: {
			"auth.email": "Email",
			"auth.password": "Password",
			"auth.signIn": "Sign in",
			"auth.signInFailed": "Unable to sign in. Please try again.",
			"auth.title": "Sign in to serve your church.",
			"auth.welcome": "Welcome to Porphyra",
			"auth.description":
				"Use the seeded development account to explore church, campus, ministry, and team workspaces.",
			"auth.continue": "Continue to Porphyra",
			"auth.createAccount": "Need an account? Create one",
			"common.all": "All",
			"common.deviceLocalTime": "{time} on this device",
			"common.close": "Close",
			"common.hello": "hello",
			"common.inspectStrings": "Inspect strings",
			"common.loading": "Loading…",
			"common.locale": "Locale",
			"common.porphyra": "Porphyra",
			"common.signOut": "Sign out",
			"churchOnboarding.addAddress": "Add address",
			"churchOnboarding.addService": "Add weekly service",
			"churchOnboarding.address": "Address (optional)",
			"churchOnboarding.addressDescription":
				"Add any international address using its two-letter country code.",
			"churchOnboarding.addressLine1": "Address line 1",
			"churchOnboarding.addressLine2": "Address line 2",
			"churchOnboarding.cancel": "Cancel",
			"churchOnboarding.campusDetails": "Location details",
			"churchOnboarding.campusName": "Location name",
			"churchOnboarding.churchName": "Church name",
			"churchOnboarding.city": "City",
			"churchOnboarding.countryCode": "Country code",
			"churchOnboarding.createChurch": "Create church",
			"churchOnboarding.creating": "Creating church…",
			"churchOnboarding.description":
				"Start with one location now. You can add more campus details as your church grows.",
			"churchOnboarding.duration": "Duration in minutes (optional)",
			"churchOnboarding.emptyDescription":
				"Create your church to begin organizing locations, services, and ministry work.",
			"churchOnboarding.emptyTitle": "No church yet",
			"churchOnboarding.friday": "Friday",
			"churchOnboarding.monday": "Monday",
			"churchOnboarding.multi.addCampus": "Add campus",
			"churchOnboarding.multi.administrative": "Administrative",
			"churchOnboarding.multi.campusNamePlaceholder": "Downtown Campus",
			"churchOnboarding.multi.campusNumber": "Campus {number}",
			"churchOnboarding.multi.campusType": "Campus type",
			"churchOnboarding.multi.campusTypeDescription":
				"Choose the option that best describes this campus.",
			"churchOnboarding.multi.countryCodeDescription":
				"Use the two-letter ISO country code, such as US or GB.",
			"churchOnboarding.multi.description":
				"Add each campus, choose the primary campus, and include any regular weekly services.",
			"churchOnboarding.multi.invalidTimeZoneError":
				"Enter a valid IANA time zone.",
			"churchOnboarding.multi.makePrimary": "Make primary",
			"churchOnboarding.multi.minimumCampusesError":
				"Add at least two campuses for a multi-campus church.",
			"churchOnboarding.multi.ministryCenter": "Ministry center",
			"churchOnboarding.multi.nameRequiredError": "Enter a campus name.",
			"churchOnboarding.multi.noServices": "We don’t have services yet",
			"churchOnboarding.multi.online": "Online",
			"churchOnboarding.multi.physical": "Physical",
			"churchOnboarding.multi.primaryCampus": "Primary campus",
			"churchOnboarding.multi.primaryDescription":
				"Choose one primary campus for the church.",
			"churchOnboarding.multi.primaryRequiredError": "Choose a primary campus.",
			"churchOnboarding.multi.removeAddress": "Remove address",
			"churchOnboarding.multi.removeCampus": "Remove campus",
			"churchOnboarding.multi.removeService": "Remove service",
			"churchOnboarding.multi.serviceNameRequiredError":
				"Enter a service name.",
			"churchOnboarding.multi.serviceNumber": "Weekly service {number}",
			"churchOnboarding.multi.timeZoneDescription":
				"Enter a canonical IANA time zone, such as America/Chicago.",
			"churchOnboarding.multi.timeZoneRequiredError": "Enter a time zone.",
			"churchOnboarding.multi.title": "Campuses",
			"churchOnboarding.multi.typeRequiredError": "Choose a campus type.",
			"churchOnboarding.multi.weeklyServices": "Weekly services",
			"churchOnboarding.multi.weeklyServicesDescription":
				"Add the regular weekly services held by this campus.",
			"churchOnboarding.multipleCampuses": "Multiple campuses",
			"churchOnboarding.multiCampusUnavailable":
				"The multi-campus editor is being connected. Choose one location to continue for now.",
			"churchOnboarding.postalCode": "Postal code",
			"churchOnboarding.region": "State, province, or region",
			"churchOnboarding.remove": "Remove",
			"churchOnboarding.saturday": "Saturday",
			"churchOnboarding.serviceDescription":
				"Sunday is selected by default, and every detail can be edited.",
			"churchOnboarding.serviceName": "Service name",
			"churchOnboarding.singleLocation": "One location",
			"churchOnboarding.startTime": "Start time",
			"churchOnboarding.structure": "Church structure",
			"churchOnboarding.submitError":
				"We could not create the church. Your details are still here; please try again.",
			"churchOnboarding.sunday": "Sunday",
			"churchOnboarding.thursday": "Thursday",
			"churchOnboarding.timeZone": "IANA time zone",
			"churchOnboarding.timeZoneDetected": "Device time zone:",
			"churchOnboarding.title": "Create your church",
			"churchOnboarding.tuesday": "Tuesday",
			"churchOnboarding.wednesday": "Wednesday",
			"churchOnboarding.weekday": "Weekday",
			"churchOnboarding.weeklyService": "Weekly recurring service (optional)",
			"churchWorkspace.campusDescription":
				"The congregations and facilities that make up this church.",
			"churchWorkspace.campuses": "Campuses",
			"churchWorkspace.campusTitle": "Your campuses",
			"churchWorkspace.loading": "Preparing your church…",
			"churchWorkspace.locations": "Location",
			"churchWorkspace.ministries": "Ministries",
			"churchWorkspace.multiEyebrow": "Multi-campus church",
			"churchWorkspace.multiWelcome":
				"Your church is ready. Start with the campuses you just created, then build out your ministries and teams.",
			"churchWorkspace.nextCampus":
				"Review each campus name, address, and time zone.",
			"churchWorkspace.nextDescription":
				"Your church is ready. These are good places to continue.",
			"churchWorkspace.nextEvent": "Plan your first event.",
			"series.create": "Set up a recurring event",
			"series.edit": "Edit recurring event",
			"series.customize": "Customize this date",
			"series.explain":
				"Choose when this event repeats and which teams serve. Saved plans keep their own details.",
			"series.oneDate":
				"Changes apply only to this date. Invite a volunteer to publish it, or save a draft to keep planning.",
			"series.recurring": "Recurring events",
			"series.empty": "No recurring events yet.",
			"series.badge": "Recurring",
			"series.inherited": "From series",
			"series.unavailable":
				"This series is unavailable or you don’t have access to it.",
			"series.noTeams": "No teams have been added to this series.",
			"series.teamsInTemplate":
				"This series’ teams are set in its session template.",
			"series.back": "Back to events",
			"series.durationLabel": "{minutes} min",
			"series.save": "Save recurring event",
			"series.error":
				"Could not save this plan. Check the dates, teams and volunteer availability.",
			"series.loadError": "Could not load recurring events.",
			"series.date": "Start date",
			"series.description": "Description",
			"series.duration": "Duration (minutes)",
			"series.interval": "Repeat every",
			"series.frequency": "Unit",
			"series.DAILY": "Days",
			"series.WEEKLY": "Weeks",
			"series.MONTHLY": "Months",
			"series.YEARLY": "Years",
			"series.repeatOn": "Repeat on",
			"series.startDay": "Same day as the start date",
			"series.ordinal": "Weekday of the month",
			"series.first": "First",
			"series.second": "Second",
			"series.third": "Third",
			"series.fourth": "Fourth",
			"series.fifth": "Fifth",
			"series.last": "Last",
			"series.ends": "Ends",
			"series.never": "Never",
			"series.until": "On date",
			"series.count": "After this many dates",
			"series.active": "Active schedule",
			"series.reminderDays": "Warning (days before)",
			"series.visibilityDays": "Show upcoming dates this many days ahead",
			"series.visibilityHelp":
				"Choose 1–365 days, covering at least the warning window. Saved plans stay visible.",
			"series.windowEmpty": "No dates in the current visibility window.",
			"series.severeDays": "Severe (days before)",
			"series.reminderHelp":
				"Severe alerts start closer to the event. Set Severe to 0 for warnings only, or Warning to 0 to turn off all reminders.",
			"series.reminderTitle": "Upcoming unplanned events",
			"series.planDate": "Plan this date",
			"series.view": "View series",
			"series.warning": "Warning",
			"series.urgencyHelp": {
				singular:
					"This event starts within the next 24 hours. Create a plan and schedule volunteers.",
				plural:
					"This event starts within the next {count} days. Create a plan and schedule volunteers.",
			},
			"series.severe": "Severe",
			"series.paused": "Paused",
			"series.preview": "Upcoming dates",
			"series.none": "No upcoming dates for this schedule.",
			"series.teams": "Teams and roles",
			"series.offset": "Call time (minutes before start)",
			"series.notes": "Team notes",
			"series.positions": "Positions",
			"series.addRole": "Add role",
			"series.remove": "Remove",
			"series.invite": "Invite a volunteer",
			"series.noInvite": "No invitation",
			"series.send": "Publish and invite",
			"series.cancelDate": "Cancel this date",
			"series.confirmCancel": "Confirm cancellation",
			"series.more": "Show more dates",
			"series.impactTitle": {
				singular: "{count} upcoming event is affected",
				plural: "{count} upcoming events are affected",
			},
			"series.impactDescription":
				"Existing plans keep their own details. Sync a plan to apply the changes, edit it yourself, or skip it for now.",
			"series.sync": "Sync",
			"series.syncAll": "Sync all",
			"series.skip": "Skip",
			"series.skipAll": "Keep existing plans",
			"series.editPlan": "Edit",
			"series.synced": "Synced",
			"series.skipped": "Skipped",
			"series.done": "Done",
			"series.syncFailed": "Can't sync automatically. Edit this plan instead.",
			"series.changesAvailable": "Series changes available",
			"churchWorkspace.nextLocation":
				"Review your location, address, and time zone.",
			"churchWorkspace.nextTeam":
				"Create ministries and teams for the people who serve.",
			"churchWorkspace.nextTitle": "Continue setting up your church",
			"churchWorkspace.nextStepUnavailable":
				"You don't have permission to make these changes.",
			"churchWorkspace.cancel": "Cancel",
			"churchWorkspace.saveChanges": "Save changes",
			"churchWorkspace.saving": "Saving…",
			"churchWorkspace.campusDialogTitle": "Review location details",
			"churchWorkspace.campusDialogDescription":
				"Update the name, address, and time zone used to schedule services.",
			"churchWorkspace.campusSelect": "Campus",
			"churchWorkspace.timeZoneInvalid":
				"Enter a valid IANA time zone, such as America/Chicago.",
			"churchWorkspace.unableToSaveCampus":
				"Unable to save these details. Please try again.",
			"churchWorkspace.ministriesDialogTitle": "Ministries and teams",
			"churchWorkspace.ministriesDialogDescription":
				"Ministries group the teams of people who serve. Add a ministry, then add its teams.",
			"churchWorkspace.noMinistries":
				"No ministries yet. Add your first one below.",
			"churchWorkspace.noTeams": "No teams yet.",
			"churchWorkspace.newMinistryName": "New ministry name",
			"churchWorkspace.addMinistry": "Add ministry",
			"churchWorkspace.newTeamName": "New team in {ministry}",
			"churchWorkspace.addTeam": "Add team",
			"churchWorkspace.unableToCreateMinistry":
				"Unable to add this ministry. Its name may already be in use.",
			"churchWorkspace.unableToCreateTeam":
				"Unable to add this team. Its name may already be in use in this ministry.",
			"churchWorkspace.eventDialogTitle": "Plan an event",
			"churchWorkspace.eventDialogDescription":
				"Start with the basics. Next, you'll choose the ministries and teams serving.",
			"churchWorkspace.continueToSetup": "Continue",
			"churchWorkspace.unableToCreateEvent":
				"Unable to create this event. Please try again.",
			"shifts.invitationCovers": "One invitation covers: {sessions}",
			"shifts.declineAlsoDrops":
				"You're already on: {sessions}. Declining takes you off those too.",
			"shifts.oneAnswer": "One answer covers all of these.",
			"doors.moved":
				"The service moved, so door times moved with it. Check they're right.",
			"doors.acknowledge": "Looks right",
			"doors.acknowledgeError": "Could not save. Please try again.",
			"roles.alsoServing": "Also: {roles}",
			"roles.couldNotKeep": "Could not keep: {roles}",
			"templates.title": "Session template",
			"templates.scope": "Which campuses to change",
			"templates.everyCampus": "Every campus",
			"templates.thisCampus": "This campus only",
			"templates.ownTemplate": "This campus uses its own template.",
			"templates.teams": "Teams and roles ({count})",
			"templates.mainTeams":
				"The series’ own teams also serve the first session on the event day. If a team is in both places, the series’ version is used.",
			"templates.name": "Template name",
			"templates.use": "Use for unplanned dates",
			"templates.none": "Use the series time only",
			"templates.edit": "Edit template",
			"templates.new": "New template",
			"templates.help":
				"Choose a template to use its sessions in this campus’s time zone. Saved plans keep their own schedules.",
			"templates.createHelp":
				"Create a schedule for any campus in this church. After saving, select it on the series to start using it.",
			"templates.editHelp":
				"Changes apply to unplanned dates at every campus using this template. Added sessions wait for confirmation on saved dates.",
			"templates.remove": "Remove session",
			"templates.newSession": "New session",
			"templates.dayOffset": "Days from the event (−2 is two days before)",
			"templates.eventDay": "Event day",
			"templates.daysBefore": {
				singular: "{count} day before",
				plural: "{count} days before",
			},
			"templates.daysAfter": {
				singular: "{count} day after",
				plural: "{count} days after",
			},
			"templates.incomplete": "Give this session a name and a start time.",
			"templates.error":
				"Could not save the template change. Check the sessions and refresh if someone else edited the template.",
			"templates.updateUpcoming":
				"Also update edited sessions on upcoming saved dates. Customized sessions are left alone, and volunteers are invited again if the time changes.",
			"templates.removeTitle": "Removed sessions on saved dates",
			"templates.removeHelp":
				"Checked dates lose the session. Unchecked dates keep it, no longer following the template.",
			"templates.removeScheduled":
				"People are scheduled. Check to cancel it anyway.",
			"templates.removeChoice": "{session}: {event} at {campus}, {when}",
			"templates.usageLoading": "Checking saved dates…",
			"sessions.pending": "Pending",
			"sessions.lapsed": "Not happening",
			"sessions.pendingHelp":
				"Added by the template. Confirm it, or invite someone, for it to happen.",
			"sessions.pendingSoon":
				"This is coming up soon. It will not happen unless you confirm it or invite someone.",
			"sessions.lapsedHelp":
				"This was not confirmed before its day, so it does not happen.",
			"sessions.confirm": "Confirm session",
			"sessions.delete": "Delete",
			"sessions.clone": "Clone",
			"sessions.cloneTitle": "Clone {session}",
			"sessions.cloneHelp":
				"The copy has the same teams, and the same people serve both.",
			"sessions.options": "Options for {session}",
			"sessions.onlyOne": "Delete (cancel the event instead)",
			"sessions.onlyOneHint":
				"This is the only session that day. Edit the event to change its date.",
			"sessions.addTeamTo": "Adds to {sessions}",
			"crews.serves": "This crew serves",
			"crews.servesHelp":
				"The same people come to everything ticked, and one invitation covers it. Other teams are not affected.",
			"crews.alsoServe": "Serve other sessions too",
			"crews.alsoThere": "{crew} comes to this too",
			"crews.named": "{crew} {team}",
			"crews.open": "{filled} of {total} filled",
			"crews.leaveTitle": "Take {crew} off {session}?",
			"crews.leaveHelp": {
				singular:
					"{count} person will be taken off this session. They keep the rest of what this crew serves.",
				plural:
					"{count} people will be taken off this session. They keep the rest of what this crew serves.",
			},
			"crews.leave": "Take off",
			"crews.rolesShared":
				"Role changes apply to every session this crew serves.",
			"crews.editHelp":
				"Role changes apply to every session this crew serves. The call time is for this day.",
			"crews.error": "Could not change this crew. Please try again.",
			"overview.noTeams": "No teams yet",
			"overview.open": {
				singular: "{count} open spot",
				plural: "{count} open spots",
			},
			"overview.waiting": {
				singular: "Waiting on {count} reply",
				plural: "Waiting on {count} replies",
			},
			"overview.full": "Full",
			"planning.backTo": "Back to",
			"planning.plannedTeams": "Planned teams",
			"sessions.cloneThis": "Clone session",
			"blocks.rename": "Rename {block}",
			"blocks.renameHelp":
				"The name tells the crews apart. It is changed for this date only.",
			"blocks.name": "Name",
			"blocks.error": "Could not save the name. Please try again.",
			"blocks.morning": "Morning",
			"blocks.afternoon": "Afternoon",
			"blocks.evening": "Evening",
			"blocks.arrives": "Call time {time}",
			"blocks.arrivesOn": "{day} call time {time}",
			"blocks.startsOn": "{day} starts at {time}",
			"teamTemplates.fromTemplate": "From a template",
			"teamTemplates.withoutTemplate": "Without a template",
			"teamTemplates.from": "From template: {template}",
			"teamTemplates.title": "Templates",
			"teamTemplates.help":
				"Set this team up once and use it for any session. Changing a template updates upcoming sessions that use it, except where someone changed the team for that date.",
			"teamTemplates.none": "No templates yet.",
			"teamTemplates.new": "New template",
			"teamTemplates.edit": "Edit {template}",
			"teamTemplates.name": "Template name",
			"teamTemplates.usedBy": {
				singular: "Used by {count} upcoming session",
				plural: "Used by {count} upcoming sessions",
			},
			"teamTemplates.deleteBlocked":
				"Could not delete this template. Please try again.",
			"teamTemplates.deleteHelp": "Sessions already using it keep their setup.",
			"teamTemplates.error":
				"Could not save the template. Check that each role has its own name, and refresh if someone else edited it.",
			"teamTemplates.setUpFrom": "Set up from",
			"teamTemplates.ownSetup": "Its own setup",
			"templates.needsDay":
				"At least one session must be on the event day (day 0).",
			"sessions.deleteTitle": "Delete {session}?",
			"sessions.deleteHelp":
				"Its teams, invitations and assignments are removed with it. This cannot be undone.",
			"sessions.reinvite":
				"Changing the time of an upcoming session asks accepted volunteers to accept again.",
			"sessions.alsoConfirms": "Inviting someone also confirms the {time}.",
			"sessions.changeError":
				"Could not change this session. Refresh and try again.",
			"series.audience": "Who is this for?",
			"series.audienceEvery": "Every campus, each with its own date",
			"series.audienceShared": "One gathering for the whole church",
			"series.audienceCampus": "One campus",
			"series.everyHelp":
				"Each campus gets its own dates in its local time. Changes here reach all of them. Saved dates can be synced from each campus's series page.",
			"series.everyLocked":
				"Every campus follows this series. Only church-wide planners can change it.",
			"series.host": "Held at",
			"series.everyCampus": "Every campus",
			"series.wholeChurch": "Whole church",
			"series.wholeChurchAt": "Whole church · {place}",
			"sessions.title": "Sessions",
			"sessions.draftTeams":
				"Choose teams for {name}. After publishing, add teams to the other sessions in the planning board.",
			"sessions.add": "Add session",
			"sessions.edit": "Change name or time",
			"sessions.name": "Session name",
			"sessions.day": "Date",
			"sessions.duration": "Minutes (optional)",
			"sessions.public": "Open to the public",
			"sessions.anchor": "Times use {zone}.",
			"sessions.fold": "If clocks turn back and the time occurs twice",
			"sessions.automatic": "Ask me to choose",
			"sessions.earlier": "Use the first time",
			"sessions.later": "Use the second time",
			"sessions.failed":
				"Could not save this session. Check the date and time. If the time occurs twice, choose which one to use.",
			"sessions.addTeam": "Add team",
			"sessions.copyTeams": "Same teams as",
			"sessions.teamError": "Could not add the team.",
			"sessions.start": "Session start",
			"sessions.arrival":
				"Volunteers will be asked to arrive when the session starts.",
			"sessions.startsAt": "Session starts at {time}",
			"sessions.forEvent": "{session}, for {event} on {day}",
			"sessions.atEvent": "{session} · {event}",
			"churchCalendar.title": "Events",
			"churchCalendar.showingDate": "Showing {date}",
			"churchCalendar.showAll": "Show all",
			"churchCalendar.emptyMonth": "No events this month.",
			"churchCalendar.emptyDay": "No events on this day.",
			"churchCalendar.loadError": "Events could not be loaded.",
			"churchCalendar.loading": "Loading events…",
			"churchCalendar.previousMonth": "Previous month",
			"churchCalendar.nextMonth": "Next month",
			"churchCalendar.severe": "Severe",
			"churchCalendar.warning": "Warning",
			"churchCalendar.viewSeries": "View series",
			"churchCalendar.sessionCount": {
				singular: "{count} session",
				plural: "{count} sessions",
			},
			"churchCalendar.showSessions": "Show the sessions of {event}",
			"churchCalendar.hideSessions": "Hide the sessions of {event}",
			"churchWorkspace.events": "Events",
			"churchWorkspace.quickActions": "Quick actions",
			"churchWorkspace.editLocation": "Edit location details",
			"churchWorkspace.editCampuses": "Edit campus details",
			"churchWorkspace.manageTeams": "Manage ministries and teams",
			"churchWorkspace.singleEyebrow": "Single-location church",
			"churchWorkspace.singleLocationDescription":
				"The home location for this church and its local schedule.",
			"churchWorkspace.singleLocationTitle": "Your location",
			"churchWorkspace.singleWelcome":
				"Your church is ready. Start with your location, then build out your ministries and teams.",
			"churchWorkspace.unavailableDescription":
				"Return to your churches and choose one you can access.",
			"churchWorkspace.unavailableTitle": "Church unavailable",
			"structure.back": "Back to {church}",
			"structure.cancel": "Cancel",
			"structure.confirm": "Yes, delete",
			"structure.delete": "Delete",
			"structure.deleteBlocked": "This can't be deleted yet.",
			"structure.deleteMinistryBlocked":
				"Remove its teams and clear its staff and events first. Nothing is deleted while it's in use.",
			"structure.deleteTeamBlocked":
				"This team still has people, planned events, staff or recurring services. Nothing is deleted while it's in use.",
			"structure.deleteTitle": "Delete {name}?",
			"structure.nameTaken": "That name is already in use.",
			"structure.rename": "Rename",
			"structure.save": "Save",
			"structure.saving": "Saving…",
			"structure.unableToSave":
				"Unable to save. Check the details and try again.",
			"structure.campuses.title": "Campuses",
			"structure.campuses.description":
				"Each campus keeps its own location, time zone and services.",
			"structure.campuses.empty": "No campuses yet.",
			"structure.campuses.add": "Add a campus",
			"structure.campuses.addDescription":
				"Give it a name and a time zone. You can fill in the address now or later.",
			"structure.campuses.primary": "Primary",
			"structure.campuses.makePrimary": "Make primary",
			"structure.campuses.edit": "Edit details",
			"structure.campuses.timeZoneFallback": "Time zone not set",
			"structure.campuses.type.physical": "In person",
			"structure.campuses.type.online": "Online",
			"structure.campuses.type.administrative": "Administrative",
			"structure.campuses.type.ministry_center": "Ministry center",
			"structure.ministries.title": "Ministries",
			"structure.ministries.description":
				"Ministries group the teams that serve together. Open a team to see its people.",
			"structure.ministries.add": "Add a ministry",
			"structure.ministries.newName": "Ministry name",
			"structure.ministries.empty": "No ministries yet",
			"structure.ministries.emptyDescription":
				"Start with a few common ones, or add your own. Nothing is created until you choose.",
			"structure.ministries.quickStart": "Common ministries",
			"structure.ministries.noTeams": "No teams yet. Add the first one below.",
			"structure.ministries.addTeam": "Add a team",
			"structure.ministries.newTeamName": "Team name",
			"structure.ministries.addFirstTeam": "Add the first team",
			"structure.ministries.teamCount": {
				singular: "{count} team",
				plural: "{count} teams",
			},
			"structure.ministries.level": "Scheduling detail",
			"structure.ministries.level.basic": "Basic",
			"structure.ministries.level.standard": "Standard",
			"structure.ministries.level.team_roles": "Team roles",
			"structure.ministries.level.detailed": "Detailed",
			"structure.ministries.levelHelp.basic":
				"Plan freely. Only double-booking is checked.",
			"structure.ministries.levelHelp.standard":
				"Adds responses, gaps and one role per person.",
			"structure.ministries.levelHelp.team_roles":
				"People can hold several roles on their own team.",
			"structure.ministries.levelHelp.detailed":
				"Adds locations, role conflicts and rules across teams.",
			"structure.team.members": "People on this team",
			"structure.team.noMembers":
				"No one is on this team yet. Invite people to join and they'll appear here.",
			"structure.team.membersStat": "Members",
			"structure.team.eventsStat": "Planned events",
			"structure.team.staffStat": "Staff",
			"structure.team.requirementsStat": "Joining requirements",
			"structure.team.requirementsOpen": {
				singular: "{count} requirement open",
				plural: "{count} requirements open",
			},
			"structure.team.unavailable": "This team isn't available to you.",
			"dashboard.church": "Church",
			"dashboard.description":
				"Choose where you want to work. Each area stays focused on the people and tasks in front of you.",
			"dashboard.friend": "friend",
			"dashboard.greeting": "Good morning, {name}",
			"dashboard.kioskDescription":
				"Create a simple, welcoming check-in experience at your campuses.",
			"dashboard.planningDescription":
				"Plan services and coordinate ministry teams across your churches.",
			"dashboard.title": "Serve your churches with clarity.",
			"dashboard.volunteerDescription":
				"Review your schedule, respond to requests, and prepare to serve.",
			"kiosk.description":
				"Create welcoming, dependable on-site experiences for your campuses.",
			"kiosk.open": "Open {title}",
			"kiosk.title": "Kiosk",
			"kiosk.workspace": "Web workspace",
			"navigation.applicationAreas": "Application areas",
			"navigation.kiosk": "Kiosk",
			"navigation.planning": "Planning",
			"navigation.volunteer": "Volunteer",
			"planning.allMinistries": "All ministries",
			"planning.confirmed": "Confirmed",
			"planning.cancelledAssignments": "Cancelled assignments",
			"planning.campusCount": {
				singular: "{count} campus",
				plural: "{count} campuses",
			},
			"planning.campus": "Campus",
			"planning.churchCardDescription": "Plan services, teams, and volunteers.",
			"planning.churchPickerDescription":
				"Choose a church to plan upcoming services and coordinate its teams.",
			"planning.churchPickerActions": "Planning actions",
			"planning.createChurch": "Create a new church",
			"planning.event": "Event",
			"planning.createEvent": "Create event",
			"planning.createEventDescription":
				"Add an upcoming event to a campus schedule. You can plan its teams after creating it.",
			"planning.creatingEvent": "Creating event…",
			"planning.eventSetupTitle": "Set up an event",
			"planning.eventSetupDescription":
				"Save the event first, then choose the ministries and teams participating in it.",
			"planning.eventSetupStep.details": "Details",
			"planning.eventSetupStep.ministries": "Ministries",
			"planning.eventSetupStep.teams": "Teams",
			"planning.eventDetails": "Event details",
			"planning.eventDetailsDescription":
				"Set when and where this event will happen. Saving creates a draft you can finish later.",
			"planning.editEvent": "Edit event",
			"planning.editEventDescription":
				"Update the event details and service time.",
			"planning.eventActions": "Event actions",
			"planning.saveDraft": "Save draft",
			"planning.saveAndContinue": "Save and continue",
			"planning.chooseMinistries": "Choose ministries",
			"planning.chooseMinistriesDescription":
				"Select every ministry participating in this event, or continue without one.",
			"planning.ministries": "Ministries",
			"planning.chooseTeams": "Choose teams",
			"planning.chooseTeamsDescription":
				"Choose the participating teams. You can publish a simple event without teams.",
			"planning.noMinistriesSelected":
				"No ministries are selected. You can still publish this event.",
			"planning.saveTeams": "Save teams",
			"planning.publishEvent": "Publish event",
			"planning.back": "Back",
			"planning.draft": "Draft",
			"planning.resumeSetup": "Resume event setup",
			"planning.buildingOpensOptional": "Building opens (optional)",
			"planning.publicDoorsOptional": "Public doors open (optional)",
			"planning.buildingOpens": "Building opens {time}",
			"planning.publicDoors": "Public doors open {time}",
			"planning.keyReminder":
				"Someone arrives before the building opens. Make sure a keyholder will be there.",
			"planning.endsAtOptional": "Ends (optional)",
			"planning.eventTitle": "Event title",
			"planning.eventStartsAt": "Event starts at {time}",
			"planning.loadingChurch": "Loading church…",
			"planning.loadingEvents": "Loading upcoming events…",
			"planning.loadingSchedule": "Loading schedule…",
			"planning.loadingChurches": "Loading churches…",
			"planning.ministry": "Ministry",
			"planning.ministryTeamCount": {
				singular: "{count} ministry team",
				plural: "{count} ministry teams",
			},
			"planning.myTeams": "My teams",
			"planning.needsAttention": "Needs attention",
			"planning.needsVolunteers": "Needs volunteers",
			"planning.noEvents": "No events are available to plan yet.",
			"planning.noEventsCreateDescription":
				"Create the first event to begin planning teams and volunteers.",
			"planning.noEventsDescription":
				"There are no upcoming events on this church schedule.",
			"planning.noUpcomingEvents": "No upcoming events",
			"planning.noTeamsYet": "This session has no teams yet",
			"planning.noTeamsYetDescription":
				"Choose Add team to pick one, or to set this up with the same teams as another session.",
			"planning.noTeams": "No teams match these filters",
			"planning.noTeamsDescription":
				"Try a different ministry or schedule view.",
			"planning.servicePlanning": "Service planning",
			"planning.role": "Role",
			"planning.roleAriaLabel": "{name}'s role",
			"planning.roster": "Roster",
			"planning.pendingRejections": "Pending rejections",
			"planning.awaitingConfirmation": "Awaiting confirmation",
			"planning.plannedTeamCount": {
				singular: "{count} planned team",
				plural: "{count} planned teams",
			},
			"planning.ready": "Ready",
			"planning.openEvent": "Open event planning",
			"planning.save": "Save",
			"planning.saveChanges": "Save changes",
			"planning.serviceRoles": "Service roles",
			"planning.show": "Show",
			"planning.startsAt": "Starts",
			"planning.upcomingEvents": "Upcoming events",
			"planning.upcomingEventCount": {
				singular: "{count} upcoming event",
				plural: "{count} upcoming events",
			},
			"planning.volunteerCount": {
				singular: "{count} volunteer",
				plural: "{count} volunteers",
			},
			"planning.applyChanges": "Apply changes",
			"planning.cancel": "Cancel",
			"planning.callDate": "Call date",
			"planning.arrivalTime": "Volunteer arrival time",
			"planning.callTimeChangeDescription":
				"Changing this asks every scheduled volunteer to confirm again.",
			"planning.callTime": "Call time",
			"planning.eventStartTime": "Event start",
			"planning.eventStartArrivalDescription":
				"Volunteers will be asked to arrive when the event starts.",
			"planning.changeRole": "Change role",
			"planning.chooseVolunteer": "Choose a volunteer for {role}.",
			"planning.confirmVolunteerChanges": "Confirm volunteer changes",
			"planning.confirmVolunteerChangesDescription":
				"Choose how to handle volunteers affected by these service changes. Reassigned volunteers receive a new request to confirm.",
			"planning.dropFromService": "Drop from service",
			"planning.dropVolunteer": "Drop volunteer",
			"planning.dropVolunteerDescription":
				"{name} will be removed from the roster and their role will become available to fill.",
			"planning.dropVolunteerTitle": "Drop {name} from this service?",
			"planning.editTeamDescription":
				"Update the roles this team needs and its call time for this service.",
			"planning.findReplacement": "{role} · Find replacement",
			"planning.noAvailableVolunteers": "No available volunteers",
			"planning.noAvailableVolunteersDescription":
				"No available volunteers for {role} on this date. Adjust team membership or availability to schedule someone.",
			"planning.noVolunteerScheduled": "No volunteer scheduled yet.",
			"planning.roleFilled": "Role is filled",
			"planning.roleFilledDescription":
				"This role was filled while this window was open.",
			"planning.reassign": "Reassign",
			"planning.scheduleVolunteer": "Schedule volunteer",
			"planning.sendingRequest": "Sending request…",
			"planning.teamCallTimeChanged":
				"The call time changed. Every scheduled volunteer will receive a new request to confirm.",
			"planning.unableToSendRequest": "Unable to send request",
			"planning.useDifferentDay": "Use a different day",
			"planning.addRole": "Add role",
			"planning.unableToLoad":
				"Unable to load this schedule. Please try again.",
			"planning.unableToSaveEvent":
				"Unable to save this event. Please try again.",
			"planning.unableToLoadChurches":
				"Unable to load your churches. Please try again.",
			"planning.volunteerDeclined": "{name} declined",
			"planning.volunteerCancelled": "{name} cancelled their assignment",
			"planning.volunteerAccepted": "Accepted",
			"planning.volunteerPending": "Pending",
			"volunteers.myServing": "My serving",
			"volunteers.myMinistries": "My ministries",
			"volunteers.noRequestsWaiting":
				"You have no requests waiting for a response.",
			"volunteers.allCampuses": "All campuses",
			"volunteers.allMyMinistries": "All my ministries",
			"volunteers.campus": "Campus",
			"volunteers.callTime": "Call time",
			"volunteers.callTimeLabel": "Call time:",
			"volunteers.availability": "Availability",
			"volunteers.accept": "Accept",
			"volunteers.decline": "Decline",
			"volunteers.mySchedule": "My schedule",
			"volunteers.eventStartsAt": "Event starts at",
			"volunteers.assignmentTiming": "{eventName} starts at {eventStartTime}.",
			"volunteers.assignmentArrivalTiming":
				"{eventName} starts at {eventStartTime}. Please arrive at {callTime}.",
			"volunteers.assignmentStartsAt": "starts at",
			"volunteers.pleaseArriveAt": "Please arrive at",
			"volunteers.assignmentActions": "Assignment actions",
			"volunteers.cancelAssignment": "Cancel assignment",
			"volunteers.cancelAssignmentFailed":
				"Your assignment could not be cancelled. Please try again.",
			"volunteers.noAssignments": "Nothing scheduled here",
			"volunteers.noAssignmentsDescription":
				"Try another campus or one of your ministries.",
			"volunteers.openRole": "Open role",
			"volunteers.requestResponseFailed":
				"Your response could not be saved. Please try again.",
			"volunteers.requests": "Requests",
			"volunteers.upcoming": "Upcoming",
			"volunteers.upcomingSchedule": "Upcoming schedule",
			"volunteers.upcomingScheduleDescription":
				"Your assignments, with the time you need to arrive first.",
			"volunteers.assignmentCount": {
				singular: "{count} assignment",
				plural: "{count} assignments",
			},
			"volunteers.assignment": "assignment",
			"volunteers.assignments": "assignments",
			"volunteers.volunteerRequest": "Volunteer request",
			"volunteers.requestLocation": "{churchName}, {campusName}",
			"volunteers.requestCallTime": "Call time: {time}",
			"volunteers.responseNeeded": "Response needed",
			"welcome.eyebrow": "Church planning by Acts 2:44 Technology",
			"welcome.title": "Tools that help your church focus on ministry.",
			"welcome.description":
				"Porphyra brings service planning, volunteer coordination, team schedules, and campus operations together in one dependable platform.",
			"welcome.createAccount": "Create a free account",
			"welcome.openSource":
				"Free and open source. Built for churches of every size.",
			"welcome.madeFor": "Made for the people who make Sunday happen.",
			"welcome.madeForDescription":
				"We reduce administrative burden so staff and volunteers can serve people with more presence, care, and confidence.",
			"welcome.planTogether": "Plan together",
			"welcome.serveTogether": "Serve together",
			"welcome.stewardWisely": "Steward wisely",
		},
		// A deliberately sparse offline locale used by development and fixture tests.
		// Missing values resolve to the declared source locale.
		test: {},
	},
} as const satisfies TranslationCatalog;

export type PorphyraTranslationKey =
	keyof (typeof porphyraCatalog)["locales"]["en"];

export type PorphyraTranslation<K extends PorphyraTranslationKey> =
	(typeof porphyraCatalog)["locales"]["en"][K];

type TemplateValues<T extends string> =
	T extends `${string}{${infer Name}}${infer Rest}`
		? Name | TemplateValues<Rest>
		: never;

export type TranslationValueNames<T extends Translation> = T extends string
	? TemplateValues<T>
	: T extends PluralizedTranslation
		? TemplateValues<T["singular"]> | TemplateValues<T["plural"]>
		: never;

export type TranslationValuesFor<T extends Translation> = Readonly<{
	[Name in TranslationValueNames<T>]: string | number;
}>;
