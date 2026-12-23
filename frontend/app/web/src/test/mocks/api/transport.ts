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
import { mockOperation as mockOperation22 } from "./operations/getRecurringEvents"
import { mockOperation as mockOperation23 } from "./operations/saveChurchSeries"
import { mockOperation as mockOperation24 } from "./operations/saveRecurringEvent"
import { mockOperation as mockOperation25 } from "./operations/editRecurringEvent"
import { mockOperation as mockOperation26 } from "./operations/syncRecurringEvent"
import { mockOperation as mockOperation27 } from "./operations/saveEventOccurrence"
import { mockOperation as mockOperation28 } from "./operations/getEventCalendar"
import { mockOperation as mockOperation29 } from "./operations/saveServiceGroup"
import { mockOperation as mockOperation30 } from "./operations/editServiceGroupShared"
import { mockOperation as mockOperation31 } from "./operations/setMinistrySchedulingLevel"
import { mockOperation as mockOperation32 } from "./operations/listTeamRoles"
import { mockOperation as mockOperation33 } from "./operations/saveTeamRole"
import { mockOperation as mockOperation34 } from "./operations/listTeamRequirements"
import { mockOperation as mockOperation35 } from "./operations/saveTeamRequirement"
import { mockOperation as mockOperation36 } from "./operations/removeTeamRequirement"
import { mockOperation as mockOperation37 } from "./operations/listMembershipRequirements"
import { mockOperation as mockOperation38 } from "./operations/listMyRequirements"
import { mockOperation as mockOperation39 } from "./operations/submitMembershipRequirement"
import { mockOperation as mockOperation40 } from "./operations/reviewMembershipRequirement"
import { mockOperation as mockOperation41 } from "./operations/listStaffAssignments"
import { mockOperation as mockOperation42 } from "./operations/saveStaffAssignment"
import { mockOperation as mockOperation43 } from "./operations/removeStaffAssignment"
import { mockOperation as mockOperation44 } from "./operations/optOutStaff"
import { mockOperation as mockOperation45 } from "./operations/getEventStaff"
import { mockOperation as mockOperation46 } from "./operations/getMyStaffSchedule"
import { mockOperation as mockOperation47 } from "./operations/saveRoleRule"
import { mockOperation as mockOperation48 } from "./operations/listRoleRules"
import { mockOperation as mockOperation49 } from "./operations/removeRoleRule"
import { mockOperation as mockOperation50 } from "./operations/previewRoleCascade"
import { mockOperation as mockOperation51 } from "./operations/applyRoleCascade"
import { mockOperation as mockOperation52 } from "./operations/saveCampusEventSession"
import { mockOperation as mockOperation53 } from "./operations/confirmCampusEventSession"
import { mockOperation as mockOperation54 } from "./operations/deleteCampusEventSession"
import { mockOperation as mockOperation55 } from "./operations/detachCampusEventTemplate"
import { mockOperation as mockOperation56 } from "./operations/getCampusEventPlanning"
import { mockOperation as mockOperation57 } from "./operations/updateCampusEvent"
import { mockOperation as mockOperation58 } from "./operations/getCampusEvents"
import { mockOperation as mockOperation59 } from "./operations/createCampusEvent"
import { mockOperation as mockOperation60 } from "./operations/createCampusEventDraft"
import { mockOperation as mockOperation61 } from "./operations/updateCampusEventDraft"
import { mockOperation as mockOperation62 } from "./operations/updateCampusEventDraftStructure"
import { mockOperation as mockOperation63 } from "./operations/publishCampusEvent"
import { mockOperation as mockOperation64 } from "./operations/getCampusEventTeamVolunteerRequests"
import { mockOperation as mockOperation65 } from "./operations/getMyVolunteerAssignments"
import { mockOperation as mockOperation66 } from "./operations/getMyVolunteerRequests"
import { mockOperation as mockOperation67 } from "./operations/createChurchEvent"
import { mockOperation as mockOperation68 } from "./operations/scheduleCampusEventMinistry"
import { mockOperation as mockOperation69 } from "./operations/scheduleCampusEventTeam"
import { mockOperation as mockOperation70 } from "./operations/updateCampusEventTeamRoleRequirements"
import { mockOperation as mockOperation71 } from "./operations/assignCampusEventVolunteer"
import { mockOperation as mockOperation72 } from "./operations/createVolunteerReplacement"
import { mockOperation as mockOperation73 } from "./operations/acceptVolunteerRequest"
import { mockOperation as mockOperation74 } from "./operations/declineVolunteerRequest"
import { mockOperation as mockOperation75 } from "./operations/changeCampusEventVolunteerRole"
import { mockOperation as mockOperation76 } from "./operations/dropCampusEventVolunteer"
import { mockOperation as mockOperation77 } from "./operations/cancelMyVolunteerAssignment"
import { mockOperation as mockOperation78 } from "./operations/respondToVolunteerRequests"
import { mockOperation as mockOperation79 } from "./operations/setVolunteerSecondaryRoles"
import { mockOperation as mockOperation80 } from "./operations/confirmCampusEventTeam"
import { mockOperation as mockOperation81 } from "./operations/getCurrentUser"
import { mockOperation as mockOperation82 } from "./operations/getChurchPermissions"
import { mockOperation as mockOperation83 } from "./operations/health_health_get"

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
	getRecurringEvents: mockOperation22,
	saveChurchSeries: mockOperation23,
	saveRecurringEvent: mockOperation24,
	editRecurringEvent: mockOperation25,
	syncRecurringEvent: mockOperation26,
	saveEventOccurrence: mockOperation27,
	getEventCalendar: mockOperation28,
	saveServiceGroup: mockOperation29,
	editServiceGroupShared: mockOperation30,
	setMinistrySchedulingLevel: mockOperation31,
	listTeamRoles: mockOperation32,
	saveTeamRole: mockOperation33,
	listTeamRequirements: mockOperation34,
	saveTeamRequirement: mockOperation35,
	removeTeamRequirement: mockOperation36,
	listMembershipRequirements: mockOperation37,
	listMyRequirements: mockOperation38,
	submitMembershipRequirement: mockOperation39,
	reviewMembershipRequirement: mockOperation40,
	listStaffAssignments: mockOperation41,
	saveStaffAssignment: mockOperation42,
	removeStaffAssignment: mockOperation43,
	optOutStaff: mockOperation44,
	getEventStaff: mockOperation45,
	getMyStaffSchedule: mockOperation46,
	saveRoleRule: mockOperation47,
	listRoleRules: mockOperation48,
	removeRoleRule: mockOperation49,
	previewRoleCascade: mockOperation50,
	applyRoleCascade: mockOperation51,
	saveCampusEventSession: mockOperation52,
	confirmCampusEventSession: mockOperation53,
	deleteCampusEventSession: mockOperation54,
	detachCampusEventTemplate: mockOperation55,
	getCampusEventPlanning: mockOperation56,
	updateCampusEvent: mockOperation57,
	getCampusEvents: mockOperation58,
	createCampusEvent: mockOperation59,
	createCampusEventDraft: mockOperation60,
	updateCampusEventDraft: mockOperation61,
	updateCampusEventDraftStructure: mockOperation62,
	publishCampusEvent: mockOperation63,
	getCampusEventTeamVolunteerRequests: mockOperation64,
	getMyVolunteerAssignments: mockOperation65,
	getMyVolunteerRequests: mockOperation66,
	createChurchEvent: mockOperation67,
	scheduleCampusEventMinistry: mockOperation68,
	scheduleCampusEventTeam: mockOperation69,
	updateCampusEventTeamRoleRequirements: mockOperation70,
	assignCampusEventVolunteer: mockOperation71,
	createVolunteerReplacement: mockOperation72,
	acceptVolunteerRequest: mockOperation73,
	declineVolunteerRequest: mockOperation74,
	changeCampusEventVolunteerRole: mockOperation75,
	dropCampusEventVolunteer: mockOperation76,
	cancelMyVolunteerAssignment: mockOperation77,
	respondToVolunteerRequests: mockOperation78,
	setVolunteerSecondaryRoles: mockOperation79,
	confirmCampusEventTeam: mockOperation80,
	getCurrentUser: mockOperation81,
	getChurchPermissions: mockOperation82,
	health_health_get: mockOperation83,
}
