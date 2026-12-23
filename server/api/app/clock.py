from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends


def get_now() -> datetime:
    """The instant a request is handled at. Tests override this dependency."""
    return datetime.now(UTC)


Now = Annotated[datetime, Depends(get_now)]
