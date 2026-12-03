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
			"churchWorkspace.nextEvent":
				"Plan your first event or recurring worship service.",
			"churchWorkspace.nextLocation":
				"Review your location, address, and time zone.",
			"churchWorkspace.nextTeam":
				"Create ministries and teams for the people who serve.",
			"churchWorkspace.nextTitle": "Continue setting up your church",
			"churchWorkspace.openPlanning": "Open planning",
			"churchWorkspace.singleEyebrow": "Single-location church",
			"churchWorkspace.singleLocationDescription":
				"The home location for this church and its local schedule.",
			"churchWorkspace.singleLocationTitle": "Your location",
			"churchWorkspace.singleWelcome":
				"Your church is ready. Start with your location, then build out your ministries and teams.",
			"churchWorkspace.teams": "Teams",
			"churchWorkspace.unavailableDescription":
				"Return to your churches and choose one you can access.",
			"churchWorkspace.unavailableTitle": "Church unavailable",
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
