"""Scheduling levels: how much machinery each ministry has opted into."""

from typing import get_args

from app.db.models import Ministry, Team
from app.schemas import SchedulingLevel

LEVELS: tuple[SchedulingLevel, ...] = get_args(SchedulingLevel)


def rank(level: SchedulingLevel) -> int:
    return LEVELS.index(level)


def ministry_level(ministry: Ministry) -> SchedulingLevel:
    return ministry.scheduling_level


def team_level(team: Team) -> SchedulingLevel:
    return ministry_level(team.ministry)
