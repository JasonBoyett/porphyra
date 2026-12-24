from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import UniqueConstraint

from app.db.field import typed_field
from app.db.models.event_base import _EventTeamBase
from app.db.relationships import typed_relationship

if TYPE_CHECKING:
    from app.db.models.campus_event_ministry import CampusEventMinistry
    from app.db.models.campus_event_team_volunteer import CampusEventTeamVolunteer
    from app.db.models.event_session import EventSession
    from app.db.models.team import Team
    from app.db.models.team_membership import TeamMembership
    from app.db.models.volunteer_request import VolunteerRequest


class CampusEventTeam(_EventTeamBase, table=True):
    __table_args__ = (UniqueConstraint("session_id", "team_id", "shift_id"),)

    session_id: UUID = typed_field(foreign_key="eventsession.id")
    session: "EventSession" = typed_relationship(back_populates="campus_teams")
    # Which crew this is, when several shifts share the session. Otherwise None.
    shift_id: UUID | None = typed_field(default=None, nullable=True)
    # The setup it follows. A value changed on this date stays as it is.
    team_template_id: UUID | None = typed_field(
        default=None, nullable=True, foreign_key="teamtemplate.id"
    )
    campus_event_ministry_id: UUID = typed_field(foreign_key="campuseventministry.id")
    event_ministry: "CampusEventMinistry" = typed_relationship(back_populates="teams")
    team: "Team" = typed_relationship(back_populates="campus_event_teams")
    confirmed_by_team_membership: "TeamMembership" = typed_relationship(
        back_populates="confirmed_campus_event_teams"
    )
    volunteers: list["CampusEventTeamVolunteer"] = typed_relationship(
        back_populates="event_team",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )
    volunteer_requests: list["VolunteerRequest"] = typed_relationship(
        back_populates="event_team",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )
