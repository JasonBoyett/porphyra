/**
 * This file was auto-generated from Porphyra OpenAPI operation IDs.
 * Do not make direct changes to this file.
 */

import type { ApiClientTransport } from "@/api/client-types"
import { mockOperation as mockOperation0 } from "./operations/getAllChurchMemberships"
import { mockOperation as mockOperation1 } from "./operations/getChurchMembership"
import { mockOperation as mockOperation2 } from "./operations/createCampus"
import { mockOperation as mockOperation3 } from "./operations/createChurch"
import { mockOperation as mockOperation4 } from "./operations/setPrimaryCampus"
import { mockOperation as mockOperation5 } from "./operations/deleteCampus"
import { mockOperation as mockOperation6 } from "./operations/updateCampus"
import { mockOperation as mockOperation7 } from "./operations/createMinistry"
import { mockOperation as mockOperation8 } from "./operations/createTeam"
import { mockOperation as mockOperation9 } from "./operations/deleteMinistry"
import { mockOperation as mockOperation10 } from "./operations/renameMinistry"
import { mockOperation as mockOperation11 } from "./operations/deleteTeam"
import { mockOperation as mockOperation12 } from "./operations/getTeam"
import { mockOperation as mockOperation13 } from "./operations/renameTeam"
import { mockOperation as mockOperation14 } from "./operations/createInvitation"
import { mockOperation as mockOperation15 } from "./operations/revokeInvitation"
import { mockOperation as mockOperation16 } from "./operations/getInvitation"
import { mockOperation as mockOperation17 } from "./operations/redeemInvitation"
import { mockOperation as mockOperation18 } from "./operations/getDashboard"
import { mockOperation as mockOperation19 } from "./operations/getSessionTemplateUsage"
import { mockOperation as mockOperation20 } from "./operations/saveSessionTemplate"
import { mockOperation as mockOperation21 } from "./operations/linkSessionTemplate"
import { mockOperation as mockOperation22 } from "./operations/getTeamTemplates"
import { mockOperation as mockOperation23 } from "./operations/saveTeamTemplate"
import { mockOperation as mockOperation24 } from "./operations/deleteTeamTemplate"
import { mockOperation as mockOperation25 } from "./operations/getRecurringEvents"
import { mockOperation as mockOperation26 } from "./operations/saveChurchSeries"
import { mockOperation as mockOperation27 } from "./operations/saveRecurringEvent"
import { mockOperation as mockOperation28 } from "./operations/editRecurringEvent"
import { mockOperation as mockOperation29 } from "./operations/syncRecurringEvent"
import { mockOperation as mockOperation30 } from "./operations/saveEventOccurrence"
import { mockOperation as mockOperation31 } from "./operations/getEventCalendar"
import { mockOperation as mockOperation32 } from "./operations/saveServiceGroup"
import { mockOperation as mockOperation33 } from "./operations/editServiceGroupShared"
import { mockOperation as mockOperation34 } from "./operations/setMinistrySchedulingLevel"
import { mockOperation as mockOperation35 } from "./operations/listTeamRoles"
import { mockOperation as mockOperation36 } from "./operations/saveTeamRole"
import { mockOperation as mockOperation37 } from "./operations/listTeamRequirements"
import { mockOperation as mockOperation38 } from "./operations/saveTeamRequirement"
import { mockOperation as mockOperation39 } from "./operations/removeTeamRequirement"
import { mockOperation as mockOperation40 } from "./operations/listMembershipRequirements"
import { mockOperation as mockOperation41 } from "./operations/listMyRequirements"
import { mockOperation as mockOperation42 } from "./operations/submitMembershipRequirement"
import { mockOperation as mockOperation43 } from "./operations/reviewMembershipRequirement"
import { mockOperation as mockOperation44 } from "./operations/listStaffAssignments"
import { mockOperation as mockOperation45 } from "./operations/saveStaffAssignment"
import { mockOperation as mockOperation46 } from "./operations/removeStaffAssignment"
import { mockOperation as mockOperation47 } from "./operations/optOutStaff"
import { mockOperation as mockOperation48 } from "./operations/getEventStaff"
import { mockOperation as mockOperation49 } from "./operations/getMyStaffSchedule"
import { mockOperation as mockOperation50 } from "./operations/saveRoleRule"
import { mockOperation as mockOperation51 } from "./operations/listRoleRules"
import { mockOperation as mockOperation52 } from "./operations/removeRoleRule"
import { mockOperation as mockOperation53 } from "./operations/previewRoleCascade"
import { mockOperation as mockOperation54 } from "./operations/applyRoleCascade"
import { mockOperation as mockOperation55 } from "./operations/saveCampusEventSession"
import { mockOperation as mockOperation56 } from "./operations/confirmCampusEventSession"
import { mockOperation as mockOperation57 } from "./operations/deleteCampusEventSession"
import { mockOperation as mockOperation58 } from "./operations/cloneCampusEventSession"
import { mockOperation as mockOperation59 } from "./operations/addCampusEventTeam"
import { mockOperation as mockOperation60 } from "./operations/copyCampusEventTeams"
import { mockOperation as mockOperation61 } from "./operations/setCampusEventTeamShift"
import { mockOperation as mockOperation62 } from "./operations/acknowledgeCampusEventDoorTimes"
import { mockOperation as mockOperation63 } from "./operations/saveCampusEventShifts"
import { mockOperation as mockOperation64 } from "./operations/detachCampusEventTemplate"
import { mockOperation as mockOperation65 } from "./operations/getCampusEventPlanning"
import { mockOperation as mockOperation66 } from "./operations/updateCampusEvent"
import { mockOperation as mockOperation67 } from "./operations/getCampusEvents"
import { mockOperation as mockOperation68 } from "./operations/createCampusEvent"
import { mockOperation as mockOperation69 } from "./operations/createCampusEventDraft"
import { mockOperation as mockOperation70 } from "./operations/updateCampusEventDraft"
import { mockOperation as mockOperation71 } from "./operations/updateCampusEventDraftStructure"
import { mockOperation as mockOperation72 } from "./operations/publishCampusEvent"
import { mockOperation as mockOperation73 } from "./operations/getCampusEventTeamVolunteerRequests"
import { mockOperation as mockOperation74 } from "./operations/getMyVolunteerAssignments"
import { mockOperation as mockOperation75 } from "./operations/getMyVolunteerRequests"
import { mockOperation as mockOperation76 } from "./operations/createChurchEvent"
import { mockOperation as mockOperation77 } from "./operations/scheduleCampusEventMinistry"
import { mockOperation as mockOperation78 } from "./operations/scheduleCampusEventTeam"
import { mockOperation as mockOperation79 } from "./operations/updateCampusEventTeamRoleRequirements"
import { mockOperation as mockOperation80 } from "./operations/assignCampusEventVolunteer"
import { mockOperation as mockOperation81 } from "./operations/createVolunteerReplacement"
import { mockOperation as mockOperation82 } from "./operations/acceptVolunteerRequest"
import { mockOperation as mockOperation83 } from "./operations/declineVolunteerRequest"
import { mockOperation as mockOperation84 } from "./operations/changeCampusEventVolunteerRole"
import { mockOperation as mockOperation85 } from "./operations/dropCampusEventVolunteer"
import { mockOperation as mockOperation86 } from "./operations/cancelMyVolunteerAssignment"
import { mockOperation as mockOperation87 } from "./operations/respondToVolunteerRequests"
import { mockOperation as mockOperation88 } from "./operations/setVolunteerSecondaryRoles"
import { mockOperation as mockOperation89 } from "./operations/confirmCampusEventTeam"
import { mockOperation as mockOperation90 } from "./operations/getCurrentUser"
import { mockOperation as mockOperation91 } from "./operations/getChurchPermissions"
import { mockOperation as mockOperation92 } from "./operations/health_health_get"

export const mockApiClientTransport: ApiClientTransport = {
	getAllChurchMemberships: mockOperation0,
	getChurchMembership: mockOperation1,
	createCampus: mockOperation2,
	createChurch: mockOperation3,
	setPrimaryCampus: mockOperation4,
	deleteCampus: mockOperation5,
	updateCampus: mockOperation6,
	createMinistry: mockOperation7,
	createTeam: mockOperation8,
	deleteMinistry: mockOperation9,
	renameMinistry: mockOperation10,
	deleteTeam: mockOperation11,
	getTeam: mockOperation12,
	renameTeam: mockOperation13,
	createInvitation: mockOperation14,
	revokeInvitation: mockOperation15,
	getInvitation: mockOperation16,
	redeemInvitation: mockOperation17,
	getDashboard: mockOperation18,
	getSessionTemplateUsage: mockOperation19,
	saveSessionTemplate: mockOperation20,
	linkSessionTemplate: mockOperation21,
	getTeamTemplates: mockOperation22,
	saveTeamTemplate: mockOperation23,
	deleteTeamTemplate: mockOperation24,
	getRecurringEvents: mockOperation25,
	saveChurchSeries: mockOperation26,
	saveRecurringEvent: mockOperation27,
	editRecurringEvent: mockOperation28,
	syncRecurringEvent: mockOperation29,
	saveEventOccurrence: mockOperation30,
	getEventCalendar: mockOperation31,
	saveServiceGroup: mockOperation32,
	editServiceGroupShared: mockOperation33,
	setMinistrySchedulingLevel: mockOperation34,
	listTeamRoles: mockOperation35,
	saveTeamRole: mockOperation36,
	listTeamRequirements: mockOperation37,
	saveTeamRequirement: mockOperation38,
	removeTeamRequirement: mockOperation39,
	listMembershipRequirements: mockOperation40,
	listMyRequirements: mockOperation41,
	submitMembershipRequirement: mockOperation42,
	reviewMembershipRequirement: mockOperation43,
	listStaffAssignments: mockOperation44,
	saveStaffAssignment: mockOperation45,
	removeStaffAssignment: mockOperation46,
	optOutStaff: mockOperation47,
	getEventStaff: mockOperation48,
	getMyStaffSchedule: mockOperation49,
	saveRoleRule: mockOperation50,
	listRoleRules: mockOperation51,
	removeRoleRule: mockOperation52,
	previewRoleCascade: mockOperation53,
	applyRoleCascade: mockOperation54,
	saveCampusEventSession: mockOperation55,
	confirmCampusEventSession: mockOperation56,
	deleteCampusEventSession: mockOperation57,
	cloneCampusEventSession: mockOperation58,
	addCampusEventTeam: mockOperation59,
	copyCampusEventTeams: mockOperation60,
	setCampusEventTeamShift: mockOperation61,
	acknowledgeCampusEventDoorTimes: mockOperation62,
	saveCampusEventShifts: mockOperation63,
	detachCampusEventTemplate: mockOperation64,
	getCampusEventPlanning: mockOperation65,
	updateCampusEvent: mockOperation66,
	getCampusEvents: mockOperation67,
	createCampusEvent: mockOperation68,
	createCampusEventDraft: mockOperation69,
	updateCampusEventDraft: mockOperation70,
	updateCampusEventDraftStructure: mockOperation71,
	publishCampusEvent: mockOperation72,
	getCampusEventTeamVolunteerRequests: mockOperation73,
	getMyVolunteerAssignments: mockOperation74,
	getMyVolunteerRequests: mockOperation75,
	createChurchEvent: mockOperation76,
	scheduleCampusEventMinistry: mockOperation77,
	scheduleCampusEventTeam: mockOperation78,
	updateCampusEventTeamRoleRequirements: mockOperation79,
	assignCampusEventVolunteer: mockOperation80,
	createVolunteerReplacement: mockOperation81,
	acceptVolunteerRequest: mockOperation82,
	declineVolunteerRequest: mockOperation83,
	changeCampusEventVolunteerRole: mockOperation84,
	dropCampusEventVolunteer: mockOperation85,
	cancelMyVolunteerAssignment: mockOperation86,
	respondToVolunteerRequests: mockOperation87,
	setVolunteerSecondaryRoles: mockOperation88,
	confirmCampusEventTeam: mockOperation89,
	getCurrentUser: mockOperation90,
	getChurchPermissions: mockOperation91,
	health_health_get: mockOperation92,
}
