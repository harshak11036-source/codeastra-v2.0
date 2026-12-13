from enum import Enum

from pydantic import BaseModel, field_validator


class EnumValueModel(BaseModel):
    """Base model that converts Enum members to their primitive values.

    SQLAlchemy returns enum members for ORM columns even when the Pydantic
    schema declares a ``Literal``. Validating those members directly raises a
    ``literal_error``; normalizing them here keeps response construction safe.
    """

    @field_validator("*", mode="before")
    @classmethod
    def _enum_to_value(cls, value):
        return value.value if isinstance(value, Enum) else value
