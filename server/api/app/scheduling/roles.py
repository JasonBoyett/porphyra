from collections.abc import Iterable, Mapping, Sequence
from uuid import UUID

from sqlmodel import Session, select

from app.db.models import CampusEventTeam, TeamRole
from app.db.schemas import RoleTemplateData, TeamRoleData


class RoleAssignment:
	"""The role metadata needed to build an event team's JSON role snapshot."""

	def __init__(
		self, *, role_name: str | None, user_id: UUID, extra: Sequence[str] = ()
	) -> None:
		self.role_name = role_name
		self.extra = extra
		self.user_id = user_id


def build_team_role_data(
	requirements: RoleTemplateData,
	assignments: Iterable[RoleAssignment],
) -> TeamRoleData:
	"""Copy requirements and attach only assignments that fill configured roles."""
	roles = {
		role_name: {
			"emoji": role.emoji,
			"count": role.count,
			"role_id": role.role_id,
			"scheduled_users": [],
		}
		for role_name, role in requirements.root.items()
	}

	for assignment in assignments:
		for name in (assignment.role_name, *assignment.extra):
			if name in roles:
				roles[name]["scheduled_users"].append(assignment.user_id)

	return TeamRoleData.model_validate(roles)


def assign_user_to_role(
	roles: TeamRoleData,
	*,
	role_name: str | None,
	user_id: UUID,
) -> TeamRoleData:
	"""Move a user into one configured role, or remove their role assignment."""
	role_data = roles.model_copy(deep=True)
	for role in role_data.root.values():
		role.scheduled_users = [
			scheduled_user_id
			for scheduled_user_id in role.scheduled_users
			if scheduled_user_id != user_id
		]

	if role_name is not None:
		role = role_data.root.get(role_name)
		if role is None:
			raise ValueError("The selected role is not configured for this team.")
		role.scheduled_users.append(user_id)

	return TeamRoleData.model_validate(role_data)


def set_secondary_roles(
	roles: TeamRoleData,
	*,
	primary: str | None,
	secondary: list[str],
	user_id: UUID,
	held: Mapping[str, int] | None = None,
) -> TeamRoleData:
	"""Place a user in their main role plus extra roles on the same team.

	`held` counts other people's places, including unanswered invitations.
	"""
	if primary is None:
		raise ValueError("Choose a main role before adding secondary roles.")
	names = list(dict.fromkeys(secondary))
	if primary in names:
		raise ValueError("A secondary role must differ from the main role.")
	role_data = assign_user_to_role(roles, role_name=primary, user_id=user_id)
	for name in names:
		role = role_data.root.get(name)
		if role is None:
			raise ValueError("The selected role is not configured for this team.")
		if max(len(role.scheduled_users), (held or {}).get(name, 0)) >= role.count:
			raise ValueError("The selected role has no remaining openings.")
		role.scheduled_users.append(user_id)
	return TeamRoleData.model_validate(role_data)


def places_taken(
	row: CampusEventTeam, role_name: str, *, excluding: UUID | None = None
) -> int:
	"""Places in a role that are filled, or held by an unanswered invitation."""
	people = [*row.volunteers] + [
		item for item in row.volunteer_requests if item.status == "pending"
	]
	return sum(
		item.team_membership_id != excluding
		and (item.role_name == role_name or role_name in item.secondary_role_names)
		for item in people
	)


def same_requirements(left: RoleTemplateData, right: RoleTemplateData) -> bool:
	"""Compare role requirements by what planners see, ignoring library ids."""

	def key(data: RoleTemplateData) -> dict[str, tuple[str | None, int]]:
		return {name: (role.emoji, role.count) for name, role in data.root.items()}

	return key(left) == key(right)


def ensure_team_roles(
	db: Session,
	team_id: UUID,
	requirements: RoleTemplateData,
) -> RoleTemplateData:
	"""Link every requirement to the team's library role, creating missing ones.

	A requirement that already carries one of this team's role ids keeps it, even
	if the event renamed the role. Otherwise the role is matched by name. This lets
	the library grow from existing screens without a separate setup step.
	"""
	library = db.exec(select(TeamRole).where(TeamRole.team_id == team_id)).all()
	by_id = {role.id: role for role in library}
	by_name = {role.name: role for role in library}
	linked = requirements.model_copy(deep=True)
	for name, requirement in linked.root.items():
		role = by_id.get(requirement.role_id) if requirement.role_id else None
		if role is None:
			role = by_name.get(name)
		if role is None:
			role = TeamRole(team_id=team_id, name=name, emoji=requirement.emoji)
			db.add(role)
			db.flush()
			by_id[role.id] = role
			by_name[name] = role
		requirement.role_id = role.id
	return linked
