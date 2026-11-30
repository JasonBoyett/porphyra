from typing import get_args

from sqlalchemy import Enum as SqlEnum


def sql_enum_from_literal_list(literal_list: object, *, name: str) -> SqlEnum:
    """Build a portable SQL enum from a string-valued Literal type alias."""
    values = get_args(literal_list)
    if not values or any(not isinstance(value, str) for value in values):
        raise TypeError("literal_list must be a string-valued Literal type alias")

    return SqlEnum(
        *values,
        name=name,
        native_enum=False,
        create_constraint=True,
    )
