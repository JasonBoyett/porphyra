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
import { mockOperation as mockOperation14 } from "./operations/setTeamScheduling"
import { mockOperation as mockOperation15 } from "./operations/createInvitation"
import { mockOperation as mockOperation16 } from "./operations/revokeInvitation"
import { mockOperation as mockOperation17 } from "./operations/getInvitation"
import { mockOperation as mockOperation18 } from "./operations/redeemInvitation"
import { mockOperation as mockOperation19 } from "./operations/getDashboard"
import { mockOperation as mockOperation20 } from "./operations/getSessionTemplateUsage"
import { mockOperation as mockOperation21 } from "./operations/saveSessionTemplate"
import { mockOperation as mockOperation22 } from "./operations/linkSessionTemplate"
import { mockOperation as mockOperation23 } from "./operations/getRecurringEvents"
import { mockOperation as mockOperation24 } from "./operations/saveChurchSeries"
import { mockOperation as mockOperation25 } from "./operations/saveRecurringEvent"
import { mockOperation as mockOperation26 } from "./operations/editRecurringEvent"
import { mockOperation as mockOperation27 } from "./operations/syncRecurringEvent"
import { mockOperation as mockOperation28 } from "./operations/saveEventOccurrence"
import { mockOperation as mockOperation29 } from "./operations/getEventCalendar"
import { mockOperation as mockOperation30 } from "./operations/saveServiceGroup"
import { mockOperation as mockOperation31 } from "./operations/editServiceGroupShared"
import { mockOperation as mockOperation32 } from "./operations/setMinistrySchedulingLevel"
import { mockOperation as mockOperation33 } from "./operations/listTeamRoles"
import { mockOperation as mockOperation34 } from "./operations/saveTeamRole"
import { mockOperation as mockOperation35 } from "./operations/listTeamRequirements"
import { mockOperation as mockOperation36 } from "./operations/saveTeamRequirement"
import { mockOperation as mockOperation37 } from "./operations/removeTeamRequirement"
import { mockOperation as mockOperation38 } from "./operations/listMembershipRequirements"
import { mockOperation as mockOperation39 } from "./operations/listMyRequirements"
import { mockOperation as mockOperation40 } from "./operations/submitMembershipRequirement"
import { mockOperation as mockOperation41 } from "./operations/reviewMembershipRequirement"
import { mockOperation as mockOperation42 } from "./operations/listStaffAssignments"
import { mockOperation as mockOperation43 } from "./operations/saveStaffAssignment"
import { mockOperation as mockOperation44 } from "./operations/removeStaffAssignment"
import { mockOperation as mockOperation45 } from "./operations/optOutStaff"
import { mockOperation as mockOperation46 } from "./operations/getEventStaff"
import { mockOperation as mockOperation47 } from "./operations/getMyStaffSchedule"
import { mockOperation as mockOperation48 } from "./operations/saveRoleRule"
import { mockOperation as mockOperation49 } from "./operations/listRoleRules"
import { mockOperation as mockOperation50 } from "./operations/removeRoleRule"
import { mockOperation as mockOperation51 } from "./operations/previewRoleCascade"
import { mockOperation as mockOperation52 } from "./operations/applyRoleCascade"
import { mockOperation as mockOperation53 } from "./operations/saveCampusEventSession"
import { mockOperation as mockOperation54 } from "./operations/confirmCampusEventSession"
import { mockOperation as mockOperation55 } from "./operations/deleteCampusEventSession"
import { mockOperation as mockOperation56 } from "./operations/acknowledgeCampusEventDoorTimes"
import { mockOperation as mockOperation57 } from "./operations/saveCampusEventShifts"
import { mockOperation as mockOperation58 } from "./operations/detachCampusEventTemplate"
import { mockOperation as mockOperation59 } from "./operations/getCampusEventPlanning"
import { mockOperation as mockOperation60 } from "./operations/updateCampusEvent"
import { mockOperation as mockOperation61 } from "./operations/getCampusEvents"
import { mockOperation as mockOperation62 } from "./operations/createCampusEvent"
import { mockOperation as mockOperation63 } from "./operations/createCampusEventDraft"
import { mockOperation as mockOperation64 } from "./operations/updateCampusEventDraft"
import { mockOperation as mockOperation65 } from "./operations/updateCampusEventDraftStructure"
import { mockOperation as mockOperation66 } from "./operations/publishCampusEvent"
import { mockOperation as mockOperation67 } from "./operations/getCampusEventTeamVolunteerRequests"
import { mockOperation as mockOperation68 } from "./operations/getMyVolunteerAssignments"
import { mockOperation as mockOperation69 } from "./operations/getMyVolunteerRequests"
import { mockOperation as mockOperation70 } from "./operations/createChurchEvent"
import { mockOperation as mockOperation71 } from "./operations/scheduleCampusEventMinistry"
import { mockOperation as mockOperation72 } from "./operations/scheduleCampusEventTeam"
import { mockOperation as mockOperation73 } from "./operations/updateCampusEventTeamRoleRequirements"
import { mockOperation as mockOperation74 } from "./operations/assignCampusEventVolunteer"
import { mockOperation as mockOperation75 } from "./operations/createVolunteerReplacement"
import { mockOperation as mockOperation76 } from "./operations/acceptVolunteerRequest"
import { mockOperation as mockOperation77 } from "./operations/declineVolunteerRequest"
import { mockOperation as mockOperation78 } from "./operations/changeCampusEventVolunteerRole"
import { mockOperation as mockOperation79 } from "./operations/dropCampusEventVolunteer"
import { mockOperation as mockOperation80 } from "./operations/cancelMyVolunteerAssignment"
import { mockOperation as mockOperation81 } from "./operations/respondToVolunteerRequests"
import { mockOperation as mockOperation82 } from "./operations/setVolunteerSecondaryRoles"
import { mockOperation as mockOperation83 } from "./operations/confirmCampusEventTeam"
import { mockOperation as mockOperation84 } from "./operations/getCurrentUser"
import { mockOperation as mockOperation85 } from "./operations/getChurchPermissions"
import { mockOperation as mockOperation86 } from "./operations/health_health_get"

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
	setTeamScheduling: mockOperation14,
	createInvitation: mockOperation15,
	revokeInvitation: mockOperation16,
	getInvitation: mockOperation17,
	redeemInvitation: mockOperation18,
	getDashboard: mockOperation19,
	getSessionTemplateUsage: mockOperation20,
	saveSessionTemplate: mockOperation21,
	linkSessionTemplate: mockOperation22,
	getRecurringEvents: mockOperation23,
	saveChurchSeries: mockOperation24,
	saveRecurringEvent: mockOperation25,
	editRecurringEvent: mockOperation26,
	syncRecurringEvent: mockOperation27,
	saveEventOccurrence: mockOperation28,
	getEventCalendar: mockOperation29,
	saveServiceGroup: mockOperation30,
	editServiceGroupShared: mockOperation31,
	setMinistrySchedulingLevel: mockOperation32,
	listTeamRoles: mockOperation33,
	saveTeamRole: mockOperation34,
	listTeamRequirements: mockOperation35,
	saveTeamRequirement: mockOperation36,
	removeTeamRequirement: mockOperation37,
	listMembershipRequirements: mockOperation38,
	listMyRequirements: mockOperation39,
	submitMembershipRequirement: mockOperation40,
	reviewMembershipRequirement: mockOperation41,
	listStaffAssignments: mockOperation42,
	saveStaffAssignment: mockOperation43,
	removeStaffAssignment: mockOperation44,
	optOutStaff: mockOperation45,
	getEventStaff: mockOperation46,
	getMyStaffSchedule: mockOperation47,
	saveRoleRule: mockOperation48,
	listRoleRules: mockOperation49,
	removeRoleRule: mockOperation50,
	previewRoleCascade: mockOperation51,
	applyRoleCascade: mockOperation52,
	saveCampusEventSession: mockOperation53,
	confirmCampusEventSession: mockOperation54,
	deleteCampusEventSession: mockOperation55,
	acknowledgeCampusEventDoorTimes: mockOperation56,
	saveCampusEventShifts: mockOperation57,
	detachCampusEventTemplate: mockOperation58,
	getCampusEventPlanning: mockOperation59,
	updateCampusEvent: mockOperation60,
	getCampusEvents: mockOperation61,
	createCampusEvent: mockOperation62,
	createCampusEventDraft: mockOperation63,
	updateCampusEventDraft: mockOperation64,
	updateCampusEventDraftStructure: mockOperation65,
	publishCampusEvent: mockOperation66,
	getCampusEventTeamVolunteerRequests: mockOperation67,
	getMyVolunteerAssignments: mockOperation68,
	getMyVolunteerRequests: mockOperation69,
	createChurchEvent: mockOperation70,
	scheduleCampusEventMinistry: mockOperation71,
	scheduleCampusEventTeam: mockOperation72,
	updateCampusEventTeamRoleRequirements: mockOperation73,
	assignCampusEventVolunteer: mockOperation74,
	createVolunteerReplacement: mockOperation75,
	acceptVolunteerRequest: mockOperation76,
	declineVolunteerRequest: mockOperation77,
	changeCampusEventVolunteerRole: mockOperation78,
	dropCampusEventVolunteer: mockOperation79,
	cancelMyVolunteerAssignment: mockOperation80,
	respondToVolunteerRequests: mockOperation81,
	setVolunteerSecondaryRoles: mockOperation82,
	confirmCampusEventTeam: mockOperation83,
	getCurrentUser: mockOperation84,
	getChurchPermissions: mockOperation85,
	health_health_get: mockOperation86,
}
