from typing import Literal

import pytest

from app.db.literal_enum import sql_enum_from_literal_list


def test_sql_enum_from_literal_list_builds_portable_constrained_enum() -> None:
    status_type = Literal["draft", "published"]

    sql_enum = sql_enum_from_literal_list(status_type, name="test_status_values")

    assert sql_enum.enums == ["draft", "published"]
    assert sql_enum.name == "test_status_values"
    assert sql_enum.native_enum is False
    assert sql_enum.create_constraint is True


@pytest.mark.parametrize("invalid_type", [str, Literal["valid", 1]])
def test_sql_enum_from_literal_list_rejects_non_string_literals(
    invalid_type: object,
) -> None:
    with pytest.raises(TypeError, match="string-valued Literal"):
        sql_enum_from_literal_list(invalid_type, name="invalid_values")
