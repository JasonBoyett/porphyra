from typing import Literal

CampusType = Literal["physical", "online", "administrative", "ministry_center"]
EventStatus = Literal["draft", "published", "cancelled"]
# How much scheduling machinery a ministry has opted into. Each level adds to
# the one before it and nothing is enforced above what a ministry chose.
SchedulingLevel = Literal["basic", "standard", "team_roles", "detailed"]
RuleKind = Literal["includes", "requires"]
OverrideKind = Literal["role_conflict", "rule_requirement", "requirement"]
RequirementKind = Literal[
    "background_check", "audition", "interview", "training", "reference", "other"
]
RequirementStatus = Literal["pending", "submitted", "approved", "rejected", "waived"]
VolunteerRequestStatus = Literal[
    "pending",
    "accepted",
    "rejected",
    "cancelled",
    "dropped",
    "rejected_resolved",
    "resolved",
]
