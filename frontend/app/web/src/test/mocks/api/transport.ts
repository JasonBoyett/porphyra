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
import { mockOperation as mockOperation19 } from "./operations/getRecurringEvents"
import { mockOperation as mockOperation20 } from "./operations/saveRecurringEvent"
import { mockOperation as mockOperation21 } from "./operations/editRecurringEvent"
import { mockOperation as mockOperation22 } from "./operations/syncRecurringEvent"
import { mockOperation as mockOperation23 } from "./operations/saveEventOccurrence"
import { mockOperation as mockOperation24 } from "./operations/getEventCalendar"
import { mockOperation as mockOperation25 } from "./operations/saveServiceGroup"
import { mockOperation as mockOperation26 } from "./operations/editServiceGroupShared"
import { mockOperation as mockOperation27 } from "./operations/setMinistrySchedulingLevel"
import { mockOperation as mockOperation28 } from "./operations/listTeamRoles"
import { mockOperation as mockOperation29 } from "./operations/saveTeamRole"
import { mockOperation as mockOperation30 } from "./operations/listTeamRequirements"
import { mockOperation as mockOperation31 } from "./operations/saveTeamRequirement"
import { mockOperation as mockOperation32 } from "./operations/removeTeamRequirement"
import { mockOperation as mockOperation33 } from "./operations/listMembershipRequirements"
import { mockOperation as mockOperation34 } from "./operations/listMyRequirements"
import { mockOperation as mockOperation35 } from "./operations/submitMembershipRequirement"
import { mockOperation as mockOperation36 } from "./operations/reviewMembershipRequirement"
import { mockOperation as mockOperation37 } from "./operations/listStaffAssignments"
import { mockOperation as mockOperation38 } from "./operations/saveStaffAssignment"
import { mockOperation as mockOperation39 } from "./operations/removeStaffAssignment"
import { mockOperation as mockOperation40 } from "./operations/optOutStaff"
import { mockOperation as mockOperation41 } from "./operations/getEventStaff"
import { mockOperation as mockOperation42 } from "./operations/getMyStaffSchedule"
import { mockOperation as mockOperation43 } from "./operations/saveRoleRule"
import { mockOperation as mockOperation44 } from "./operations/listRoleRules"
import { mockOperation as mockOperation45 } from "./operations/removeRoleRule"
import { mockOperation as mockOperation46 } from "./operations/previewRoleCascade"
import { mockOperation as mockOperation47 } from "./operations/applyRoleCascade"
import { mockOperation as mockOperation48 } from "./operations/getCampusEventPlanning"
import { mockOperation as mockOperation49 } from "./operations/updateCampusEvent"
import { mockOperation as mockOperation50 } from "./operations/getCampusEvents"
import { mockOperation as mockOperation51 } from "./operations/createCampusEvent"
import { mockOperation as mockOperation52 } from "./operations/createCampusEventDraft"
import { mockOperation as mockOperation53 } from "./operations/updateCampusEventDraft"
import { mockOperation as mockOperation54 } from "./operations/updateCampusEventDraftStructure"
import { mockOperation as mockOperation55 } from "./operations/publishCampusEvent"
import { mockOperation as mockOperation56 } from "./operations/getCampusEventTeamVolunteerRequests"
import { mockOperation as mockOperation57 } from "./operations/getMyVolunteerAssignments"
import { mockOperation as mockOperation58 } from "./operations/getMyVolunteerRequests"
import { mockOperation as mockOperation59 } from "./operations/createChurchEvent"
import { mockOperation as mockOperation60 } from "./operations/scheduleCampusEventMinistry"
import { mockOperation as mockOperation61 } from "./operations/scheduleCampusEventTeam"
import { mockOperation as mockOperation62 } from "./operations/updateCampusEventTeamRoleRequirements"
import { mockOperation as mockOperation63 } from "./operations/assignCampusEventVolunteer"
import { mockOperation as mockOperation64 } from "./operations/createVolunteerReplacement"
import { mockOperation as mockOperation65 } from "./operations/acceptVolunteerRequest"
import { mockOperation as mockOperation66 } from "./operations/declineVolunteerRequest"
import { mockOperation as mockOperation67 } from "./operations/changeCampusEventVolunteerRole"
import { mockOperation as mockOperation68 } from "./operations/dropCampusEventVolunteer"
import { mockOperation as mockOperation69 } from "./operations/cancelMyVolunteerAssignment"
import { mockOperation as mockOperation70 } from "./operations/respondToVolunteerRequests"
import { mockOperation as mockOperation71 } from "./operations/setVolunteerSecondaryRoles"
import { mockOperation as mockOperation72 } from "./operations/confirmCampusEventTeam"
import { mockOperation as mockOperation73 } from "./operations/getCurrentUser"
import { mockOperation as mockOperation74 } from "./operations/getChurchPermissions"
import { mockOperation as mockOperation75 } from "./operations/health_health_get"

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
	getRecurringEvents: mockOperation19,
	saveRecurringEvent: mockOperation20,
	editRecurringEvent: mockOperation21,
	syncRecurringEvent: mockOperation22,
	saveEventOccurrence: mockOperation23,
	getEventCalendar: mockOperation24,
	saveServiceGroup: mockOperation25,
	editServiceGroupShared: mockOperation26,
	setMinistrySchedulingLevel: mockOperation27,
	listTeamRoles: mockOperation28,
	saveTeamRole: mockOperation29,
	listTeamRequirements: mockOperation30,
	saveTeamRequirement: mockOperation31,
	removeTeamRequirement: mockOperation32,
	listMembershipRequirements: mockOperation33,
	listMyRequirements: mockOperation34,
	submitMembershipRequirement: mockOperation35,
	reviewMembershipRequirement: mockOperation36,
	listStaffAssignments: mockOperation37,
	saveStaffAssignment: mockOperation38,
	removeStaffAssignment: mockOperation39,
	optOutStaff: mockOperation40,
	getEventStaff: mockOperation41,
	getMyStaffSchedule: mockOperation42,
	saveRoleRule: mockOperation43,
	listRoleRules: mockOperation44,
	removeRoleRule: mockOperation45,
	previewRoleCascade: mockOperation46,
	applyRoleCascade: mockOperation47,
	getCampusEventPlanning: mockOperation48,
	updateCampusEvent: mockOperation49,
	getCampusEvents: mockOperation50,
	createCampusEvent: mockOperation51,
	createCampusEventDraft: mockOperation52,
	updateCampusEventDraft: mockOperation53,
	updateCampusEventDraftStructure: mockOperation54,
	publishCampusEvent: mockOperation55,
	getCampusEventTeamVolunteerRequests: mockOperation56,
	getMyVolunteerAssignments: mockOperation57,
	getMyVolunteerRequests: mockOperation58,
	createChurchEvent: mockOperation59,
	scheduleCampusEventMinistry: mockOperation60,
	scheduleCampusEventTeam: mockOperation61,
	updateCampusEventTeamRoleRequirements: mockOperation62,
	assignCampusEventVolunteer: mockOperation63,
	createVolunteerReplacement: mockOperation64,
	acceptVolunteerRequest: mockOperation65,
	declineVolunteerRequest: mockOperation66,
	changeCampusEventVolunteerRole: mockOperation67,
	dropCampusEventVolunteer: mockOperation68,
	cancelMyVolunteerAssignment: mockOperation69,
	respondToVolunteerRequests: mockOperation70,
	setVolunteerSecondaryRoles: mockOperation71,
	confirmCampusEventTeam: mockOperation72,
	getCurrentUser: mockOperation73,
	getChurchPermissions: mockOperation74,
	health_health_get: mockOperation75,
}
