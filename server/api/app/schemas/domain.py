from typing import Literal

CampusType = Literal["physical", "online", "administrative", "ministry_center"]
EventStatus = Literal["draft", "published", "cancelled"]
VolunteerRequestStatus = Literal[
    "pending",
    "accepted",
    "rejected",
    "cancelled",
    "dropped",
    "rejected_resolved",
    "resolved",
]
