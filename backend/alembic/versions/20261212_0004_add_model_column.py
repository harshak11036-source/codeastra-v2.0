"""Add selected_model column to ai_provider_keys.

Revision ID: 20261212_0004
Revises: 20261212_0003
Create Date: 2026-12-12
"""
from typing import Sequence, Union

from alembic import op

revision: str = "20261212_0004"
down_revision: Union[str, None] = "20261212_0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE ai_provider_keys "
        "ADD COLUMN IF NOT EXISTS model VARCHAR(255)"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE ai_provider_keys DROP COLUMN IF EXISTS model")
