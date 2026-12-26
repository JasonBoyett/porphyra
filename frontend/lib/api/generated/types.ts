/**
 * This file was auto-generated from the Porphyra OpenAPI schemas.
 * Do not make direct changes to this file.
 */

import type { components, operations, paths } from "./openapi";

export type { components, operations, paths };

export type ApiRoute = keyof paths;
export type ApiOperationId = keyof operations;
export type ApiSuccessStatus = 200 | 201 | 202 | 204;
export type ApiJsonResponse<TResponse> = TResponse extends {
	content: { "application/json": infer TData };
}
	? TData
	: void;
export type ApiOperationResponse<TOperationId extends ApiOperationId> =
	operations[TOperationId] extends { responses: infer TResponses }
		? TResponses extends Record<number, unknown>
			? ApiJsonResponse<TResponses[Extract<keyof TResponses, ApiSuccessStatus>]>
			: never
		: never;
export type ApiOperationRequest<TOperationId extends ApiOperationId> =
	operations[TOperationId] extends {
		requestBody: { content: { "application/json": infer TData } };
	}
		? TData
		: never;
export type ApiOperationPath<TOperationId extends ApiOperationId> =
	operations[TOperationId] extends { parameters: { path: infer TData } }
		? TData
		: never;
export type ApiOperationQuery<TOperationId extends ApiOperationId> =
	operations[TOperationId] extends { parameters: { query?: infer TData } }
		? NonNullable<TData>
		: never;
type ApiOperationDataPart<TData> = [TData] extends [never] ? {} : TData;
export type ApiOperationInput<TOperationId extends ApiOperationId> =
	ApiOperationDataPart<ApiOperationPath<TOperationId>> &
		ApiOperationDataPart<ApiOperationQuery<TOperationId>> &
		ApiOperationDataPart<ApiOperationRequest<TOperationId>>;

type ApiSyncResourceActionMethod<
	TOperationId extends ApiOperationId,
	TBoundParameter extends PropertyKey,
> = keyof Omit<ApiOperationInput<TOperationId>, TBoundParameter> extends never
	? () => Promise<ApiOperationResponse<TOperationId>>
	: (
			input: Omit<ApiOperationInput<TOperationId>, TBoundParameter>,
		) => Promise<ApiOperationResponse<TOperationId>>;

export type AddEventTeam = components["schemas"]["AddEventTeam"];
export type AffectedVolunteerAction =
	components["schemas"]["AffectedVolunteerAction"];
export type AssignVolunteerRequest =
	components["schemas"]["AssignVolunteerRequest"];
export type BulkResponseInput = components["schemas"]["BulkResponseInput"];
export type BulkResponseItem = components["schemas"]["BulkResponseItem"];
export type BulkResponseResult = components["schemas"]["BulkResponseResult"];
export type CalendarOpenDate = components["schemas"]["CalendarOpenDate"];
export type CampusAddressRequest =
	components["schemas"]["CampusAddressRequest"];
export type CampusEventDraftMinistryRequest =
	components["schemas"]["CampusEventDraftMinistryRequest"];
export type CampusEventListItem = components["schemas"]["CampusEventListItem"];
export type CampusEventMinistryScheduleResponse =
	components["schemas"]["CampusEventMinistryScheduleResponse"];
export type CampusEventPlanningResponse =
	components["schemas"]["CampusEventPlanningResponse"];
export type CampusEventResponse = components["schemas"]["CampusEventResponse"];
export type CampusEventTeamScheduleResponse =
	components["schemas"]["CampusEventTeamScheduleResponse"];
export type CampusLocationResponse =
	components["schemas"]["CampusLocationResponse"];
export type CampusPermissionSnapshot =
	components["schemas"]["CampusPermissionSnapshot"];
export type CampusResponse = components["schemas"]["CampusResponse"];
export type CascadeApplyInput = components["schemas"]["CascadeApplyInput"];
export type CascadeApplyResult = components["schemas"]["CascadeApplyResult"];
export type CascadeEntry = components["schemas"]["CascadeEntry"];
export type CascadeFailure = components["schemas"]["CascadeFailure"];
export type CascadePreviewInput = components["schemas"]["CascadePreviewInput"];
export type CascadeTarget = components["schemas"]["CascadeTarget"];
export type ChurchMembership = components["schemas"]["ChurchMembership"];
export type ChurchPermissionSnapshot =
	components["schemas"]["ChurchPermissionSnapshot"];
export type ChurchResponse = components["schemas"]["ChurchResponse"];
export type ChurchSeriesInput = components["schemas"]["ChurchSeriesInput"];
export type ChurchSeriesResponse =
	components["schemas"]["ChurchSeriesResponse"];
export type CloneSession = components["schemas"]["CloneSession"];
export type ConfirmScheduleRequest =
	components["schemas"]["ConfirmScheduleRequest"];
export type CopyEventTeams = components["schemas"]["CopyEventTeams"];
export type CreateCampusEventRequest =
	components["schemas"]["CreateCampusEventRequest"];
export type CreateCampusRequest = components["schemas"]["CreateCampusRequest"];
export type CreateChurchEventRequest =
	components["schemas"]["CreateChurchEventRequest"];
export type CreateChurchRequest = components["schemas"]["CreateChurchRequest"];
export type CreateInvitationRequest =
	components["schemas"]["CreateInvitationRequest"];
export type CreateMinistryRequest =
	components["schemas"]["CreateMinistryRequest"];
export type CreateRecurringServiceRequest =
	components["schemas"]["CreateRecurringServiceRequest"];
export type CreateTeamRequest = components["schemas"]["CreateTeamRequest"];
export type CreatedInvitationResponse =
	components["schemas"]["CreatedInvitationResponse"];
export type DashboardCampusResponse =
	components["schemas"]["DashboardCampusResponse"];
export type DashboardChurchResponse =
	components["schemas"]["DashboardChurchResponse"];
export type DashboardMinistryResponse =
	components["schemas"]["DashboardMinistryResponse"];
export type DashboardResponse = components["schemas"]["DashboardResponse"];
export type DashboardTeamResponse =
	components["schemas"]["DashboardTeamResponse"];
export type DashboardViewerResponse =
	components["schemas"]["DashboardViewerResponse"];
export type EditSeriesInput = components["schemas"]["EditSeriesInput"];
export type EventCalendarResponse =
	components["schemas"]["EventCalendarResponse"];
export type EventResponse = components["schemas"]["EventResponse"];
export type EventSessionResponse =
	components["schemas"]["EventSessionResponse"];
export type EventShift = components["schemas"]["EventShift"];
export type EventStaffResponse = components["schemas"]["EventStaffResponse"];
export type GroupSharedInput = components["schemas"]["GroupSharedInput"];
export type HTTPValidationError = components["schemas"]["HTTPValidationError"];
export type InvitationRequirementInput =
	components["schemas"]["InvitationRequirementInput"];
export type InvitationResponse = components["schemas"]["InvitationResponse"];
export type LibraryRoleInput = components["schemas"]["LibraryRoleInput"];
export type LibraryRoleResponse = components["schemas"]["LibraryRoleResponse"];
export type MembershipRequirementResponse =
	components["schemas"]["MembershipRequirementResponse"];
export type MinistryResponse = components["schemas"]["MinistryResponse"];
export type MyVolunteerAssignmentResponse =
	components["schemas"]["MyVolunteerAssignmentResponse"];
export type MyVolunteerAssignmentsResponse =
	components["schemas"]["MyVolunteerAssignmentsResponse"];
export type OccurrenceInput = components["schemas"]["OccurrenceInput"];
export type Recurrence = components["schemas"]["Recurrence"];
export type RecurringSchedule = components["schemas"]["RecurringSchedule"];
export type RecurringServiceResponse =
	components["schemas"]["RecurringServiceResponse"];
export type RedeemInvitationRequest =
	components["schemas"]["RedeemInvitationRequest"];
export type RedeemedInvitationResponse =
	components["schemas"]["RedeemedInvitationResponse"];
export type RenameRequest = components["schemas"]["RenameRequest"];
export type RequirementReview = components["schemas"]["RequirementReview"];
export type RequirementSubmission =
	components["schemas"]["RequirementSubmission"];
export type RoleRuleInput = components["schemas"]["RoleRuleInput"];
export type RoleRuleResponse = components["schemas"]["RoleRuleResponse"];
export type RoleTemplateData = components["schemas"]["RoleTemplateData"];
export type SaveCampusEventSessionRequest =
	components["schemas"]["SaveCampusEventSessionRequest"];
export type SaveEventShifts = components["schemas"]["SaveEventShifts"];
export type SaveSessionTemplate = components["schemas"]["SaveSessionTemplate"];
export type SaveTeamTemplate = components["schemas"]["SaveTeamTemplate"];
export type ScheduleMinistryRequest =
	components["schemas"]["ScheduleMinistryRequest"];
export type ScheduleTeamRequest = components["schemas"]["ScheduleTeamRequest"];
export type ScheduledMinistryResponse =
	components["schemas"]["ScheduledMinistryResponse"];
export type ScheduledTeamResponse =
	components["schemas"]["ScheduledTeamResponse"];
export type ScheduledVolunteerResponse =
	components["schemas"]["ScheduledVolunteerResponse"];
export type SchedulingLevelInput =
	components["schemas"]["SchedulingLevelInput"];
export type SchedulingLevelResponse =
	components["schemas"]["SchedulingLevelResponse"];
export type SecondaryRolesInput = components["schemas"]["SecondaryRolesInput"];
export type SeriesInput = components["schemas"]["SeriesInput"];
export type SeriesResponse = components["schemas"]["SeriesResponse"];
export type SeriesTeam = components["schemas"]["SeriesTeam"];
export type ServiceGroupInput = components["schemas"]["ServiceGroupInput"];
export type ServiceGroupResponse =
	components["schemas"]["ServiceGroupResponse"];
export type SessionTemplateDetails =
	components["schemas"]["SessionTemplateDetails"];
export type SetPrimaryCampusRequest =
	components["schemas"]["SetPrimaryCampusRequest"];
export type SetTeamShift = components["schemas"]["SetTeamShift"];
export type ShiftInput = components["schemas"]["ShiftInput"];
export type StaffInput = components["schemas"]["StaffInput"];
export type StaffOptOutInput = components["schemas"]["StaffOptOutInput"];
export type StaffOptOutResponse = components["schemas"]["StaffOptOutResponse"];
export type StaffResponse = components["schemas"]["StaffResponse"];
export type StaffScheduleItem = components["schemas"]["StaffScheduleItem"];
export type SyncSeriesInput = components["schemas"]["SyncSeriesInput"];
export type TeamDetailResponse = components["schemas"]["TeamDetailResponse"];
export type TeamMemberResponse = components["schemas"]["TeamMemberResponse"];
export type TeamPermissionSnapshot =
	components["schemas"]["TeamPermissionSnapshot"];
export type TeamRequirementInput =
	components["schemas"]["TeamRequirementInput"];
export type TeamRequirementResponse =
	components["schemas"]["TeamRequirementResponse"];
export type TeamResponse = components["schemas"]["TeamResponse"];
export type TeamRoleResponse = components["schemas"]["TeamRoleResponse"];
export type TeamRoleResponseData =
	components["schemas"]["TeamRoleResponseData"];
export type TeamTemplateDetails = components["schemas"]["TeamTemplateDetails"];
export type TemplateLink = components["schemas"]["TemplateLink"];
export type TemplateShift = components["schemas"]["TemplateShift"];
export type TemplateSlot = components["schemas"]["TemplateSlot"];
export type TemplateUsage = components["schemas"]["TemplateUsage"];
export type UpdateCampusEventDraftRequest =
	components["schemas"]["UpdateCampusEventDraftRequest"];
export type UpdateCampusEventDraftStructureRequest =
	components["schemas"]["UpdateCampusEventDraftStructureRequest"];
export type UpdateCampusEventRequest =
	components["schemas"]["UpdateCampusEventRequest"];
export type UpdateCampusRequest = components["schemas"]["UpdateCampusRequest"];
export type UpdateTeamRoleRequirementsRequest =
	components["schemas"]["UpdateTeamRoleRequirementsRequest"];
export type UpdateVolunteerRoleRequest =
	components["schemas"]["UpdateVolunteerRoleRequest"];
export type User = components["schemas"]["User"];
export type ValidationError = components["schemas"]["ValidationError"];
export type VolunteerAssignmentResponse =
	components["schemas"]["VolunteerAssignmentResponse"];
export type VolunteerChoice = components["schemas"]["VolunteerChoice"];
export type VolunteerRequestResponse =
	components["schemas"]["VolunteerRequestResponse"];
export type VolunteerRequestRosterResponse =
	components["schemas"]["VolunteerRequestRosterResponse"];
export type VolunteerResponseInput =
	components["schemas"]["VolunteerResponseInput"];
export type WallClockDateTime = components["schemas"]["WallClockDateTime"];
export type _RoleInfoForTemplate =
	components["schemas"]["_RoleInfoForTemplate"];

export type ApiSyncResourceActionMethods<TTag extends string> =
	TTag extends "volunteer-requests"
		? {
				accept: ApiSyncResourceActionMethod<
					"acceptVolunteerRequest",
					"event_team_id" | "request_id"
				>;
				decline: ApiSyncResourceActionMethod<
					"declineVolunteerRequest",
					"event_team_id" | "request_id"
				>;
			}
		: TTag extends "volunteer-assignments"
			? {
					cancel: ApiSyncResourceActionMethod<
						"cancelMyVolunteerAssignment",
						"event_team_id" | "volunteer_id"
					>;
				}
			: TTag extends "campus-event-teams"
				? {
						updateRoleRequirements: ApiSyncResourceActionMethod<
							"updateCampusEventTeamRoleRequirements",
							"event_team_id"
						>;
						assignVolunteer: ApiSyncResourceActionMethod<
							"assignCampusEventVolunteer",
							"event_team_id"
						>;
						createVolunteerReplacement: ApiSyncResourceActionMethod<
							"createVolunteerReplacement",
							"event_team_id"
						>;
						changeVolunteerRole: ApiSyncResourceActionMethod<
							"changeCampusEventVolunteerRole",
							"event_team_id"
						>;
						dropVolunteer: ApiSyncResourceActionMethod<
							"dropCampusEventVolunteer",
							"event_team_id"
						>;
					}
				: {};
