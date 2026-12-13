"""Initial schema baseline.

Revision ID: 20261211_0001
Revises:
Create Date: 2026-12-11

This baseline creates the schema from the SQLAlchemy metadata. Future changes
must be generated with ``alembic revision --autogenerate -m "..."`` so they
can be applied incrementally.
"""
from typing import Sequence, Union

from alembic import op

from app.db.models import Base

revision: str = "20261211_0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind(), checkfirst=True)


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind(), checkfirst=True)
