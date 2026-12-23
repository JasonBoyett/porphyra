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
import { mockOperation as mockOperation19 } from "./operations/saveSessionTemplate"
import { mockOperation as mockOperation20 } from "./operations/linkSessionTemplate"
import { mockOperation as mockOperation21 } from "./operations/getRecurringEvents"
import { mockOperation as mockOperation22 } from "./operations/saveRecurringEvent"
import { mockOperation as mockOperation23 } from "./operations/editRecurringEvent"
import { mockOperation as mockOperation24 } from "./operations/syncRecurringEvent"
import { mockOperation as mockOperation25 } from "./operations/saveEventOccurrence"
import { mockOperation as mockOperation26 } from "./operations/getEventCalendar"
import { mockOperation as mockOperation27 } from "./operations/saveServiceGroup"
import { mockOperation as mockOperation28 } from "./operations/editServiceGroupShared"
import { mockOperation as mockOperation29 } from "./operations/setMinistrySchedulingLevel"
import { mockOperation as mockOperation30 } from "./operations/listTeamRoles"
import { mockOperation as mockOperation31 } from "./operations/saveTeamRole"
import { mockOperation as mockOperation32 } from "./operations/listTeamRequirements"
import { mockOperation as mockOperation33 } from "./operations/saveTeamRequirement"
import { mockOperation as mockOperation34 } from "./operations/removeTeamRequirement"
import { mockOperation as mockOperation35 } from "./operations/listMembershipRequirements"
import { mockOperation as mockOperation36 } from "./operations/listMyRequirements"
import { mockOperation as mockOperation37 } from "./operations/submitMembershipRequirement"
import { mockOperation as mockOperation38 } from "./operations/reviewMembershipRequirement"
import { mockOperation as mockOperation39 } from "./operations/listStaffAssignments"
import { mockOperation as mockOperation40 } from "./operations/saveStaffAssignment"
import { mockOperation as mockOperation41 } from "./operations/removeStaffAssignment"
import { mockOperation as mockOperation42 } from "./operations/optOutStaff"
import { mockOperation as mockOperation43 } from "./operations/getEventStaff"
import { mockOperation as mockOperation44 } from "./operations/getMyStaffSchedule"
import { mockOperation as mockOperation45 } from "./operations/saveRoleRule"
import { mockOperation as mockOperation46 } from "./operations/listRoleRules"
import { mockOperation as mockOperation47 } from "./operations/removeRoleRule"
import { mockOperation as mockOperation48 } from "./operations/previewRoleCascade"
import { mockOperation as mockOperation49 } from "./operations/applyRoleCascade"
import { mockOperation as mockOperation50 } from "./operations/saveCampusEventSession"
import { mockOperation as mockOperation51 } from "./operations/getCampusEventPlanning"
import { mockOperation as mockOperation52 } from "./operations/updateCampusEvent"
import { mockOperation as mockOperation53 } from "./operations/getCampusEvents"
import { mockOperation as mockOperation54 } from "./operations/createCampusEvent"
import { mockOperation as mockOperation55 } from "./operations/createCampusEventDraft"
import { mockOperation as mockOperation56 } from "./operations/updateCampusEventDraft"
import { mockOperation as mockOperation57 } from "./operations/updateCampusEventDraftStructure"
import { mockOperation as mockOperation58 } from "./operations/publishCampusEvent"
import { mockOperation as mockOperation59 } from "./operations/getCampusEventTeamVolunteerRequests"
import { mockOperation as mockOperation60 } from "./operations/getMyVolunteerAssignments"
import { mockOperation as mockOperation61 } from "./operations/getMyVolunteerRequests"
import { mockOperation as mockOperation62 } from "./operations/createChurchEvent"
import { mockOperation as mockOperation63 } from "./operations/scheduleCampusEventMinistry"
import { mockOperation as mockOperation64 } from "./operations/scheduleCampusEventTeam"
import { mockOperation as mockOperation65 } from "./operations/updateCampusEventTeamRoleRequirements"
import { mockOperation as mockOperation66 } from "./operations/assignCampusEventVolunteer"
import { mockOperation as mockOperation67 } from "./operations/createVolunteerReplacement"
import { mockOperation as mockOperation68 } from "./operations/acceptVolunteerRequest"
import { mockOperation as mockOperation69 } from "./operations/declineVolunteerRequest"
import { mockOperation as mockOperation70 } from "./operations/changeCampusEventVolunteerRole"
import { mockOperation as mockOperation71 } from "./operations/dropCampusEventVolunteer"
import { mockOperation as mockOperation72 } from "./operations/cancelMyVolunteerAssignment"
import { mockOperation as mockOperation73 } from "./operations/respondToVolunteerRequests"
import { mockOperation as mockOperation74 } from "./operations/setVolunteerSecondaryRoles"
import { mockOperation as mockOperation75 } from "./operations/confirmCampusEventTeam"
import { mockOperation as mockOperation76 } from "./operations/getCurrentUser"
import { mockOperation as mockOperation77 } from "./operations/getChurchPermissions"
import { mockOperation as mockOperation78 } from "./operations/health_health_get"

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
	saveSessionTemplate: mockOperation19,
	linkSessionTemplate: mockOperation20,
	getRecurringEvents: mockOperation21,
	saveRecurringEvent: mockOperation22,
	editRecurringEvent: mockOperation23,
	syncRecurringEvent: mockOperation24,
	saveEventOccurrence: mockOperation25,
	getEventCalendar: mockOperation26,
	saveServiceGroup: mockOperation27,
	editServiceGroupShared: mockOperation28,
	setMinistrySchedulingLevel: mockOperation29,
	listTeamRoles: mockOperation30,
	saveTeamRole: mockOperation31,
	listTeamRequirements: mockOperation32,
	saveTeamRequirement: mockOperation33,
	removeTeamRequirement: mockOperation34,
	listMembershipRequirements: mockOperation35,
	listMyRequirements: mockOperation36,
	submitMembershipRequirement: mockOperation37,
	reviewMembershipRequirement: mockOperation38,
	listStaffAssignments: mockOperation39,
	saveStaffAssignment: mockOperation40,
	removeStaffAssignment: mockOperation41,
	optOutStaff: mockOperation42,
	getEventStaff: mockOperation43,
	getMyStaffSchedule: mockOperation44,
	saveRoleRule: mockOperation45,
	listRoleRules: mockOperation46,
	removeRoleRule: mockOperation47,
	previewRoleCascade: mockOperation48,
	applyRoleCascade: mockOperation49,
	saveCampusEventSession: mockOperation50,
	getCampusEventPlanning: mockOperation51,
	updateCampusEvent: mockOperation52,
	getCampusEvents: mockOperation53,
	createCampusEvent: mockOperation54,
	createCampusEventDraft: mockOperation55,
	updateCampusEventDraft: mockOperation56,
	updateCampusEventDraftStructure: mockOperation57,
	publishCampusEvent: mockOperation58,
	getCampusEventTeamVolunteerRequests: mockOperation59,
	getMyVolunteerAssignments: mockOperation60,
	getMyVolunteerRequests: mockOperation61,
	createChurchEvent: mockOperation62,
	scheduleCampusEventMinistry: mockOperation63,
	scheduleCampusEventTeam: mockOperation64,
	updateCampusEventTeamRoleRequirements: mockOperation65,
	assignCampusEventVolunteer: mockOperation66,
	createVolunteerReplacement: mockOperation67,
	acceptVolunteerRequest: mockOperation68,
	declineVolunteerRequest: mockOperation69,
	changeCampusEventVolunteerRole: mockOperation70,
	dropCampusEventVolunteer: mockOperation71,
	cancelMyVolunteerAssignment: mockOperation72,
	respondToVolunteerRequests: mockOperation73,
	setVolunteerSecondaryRoles: mockOperation74,
	confirmCampusEventTeam: mockOperation75,
	getCurrentUser: mockOperation76,
	getChurchPermissions: mockOperation77,
	health_health_get: mockOperation78,
}
