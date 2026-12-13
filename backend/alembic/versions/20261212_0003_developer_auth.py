"""Add developer authentication fields.

Developers are a separate login entity from client/admin profiles. They need
their own password hash, and profile edits need an ``updated_at`` timestamp.

Revision ID: 20261212_0003
Revises: 20261211_0002
Create Date: 2026-12-12
"""
from typing import Sequence, Union

from alembic import op

revision: str = "20261212_0003"
down_revision: Union[str, None] = "20261211_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE developers "
        "ADD COLUMN IF NOT EXISTS hashed_password VARCHAR(255)"
    )
    op.execute(
        "ALTER TABLE developers "
        "ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ"
    )
    op.execute(
        "UPDATE developers SET updated_at = created_at WHERE updated_at IS NULL"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE developers DROP COLUMN IF EXISTS updated_at")
    op.execute("ALTER TABLE developers DROP COLUMN IF EXISTS hashed_password")
