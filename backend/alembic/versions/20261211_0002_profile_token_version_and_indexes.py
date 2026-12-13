"""Add profile token version and align query indexes.

Revision ID: 20261211_0002
Revises: 20261211_0001
Create Date: 2026-12-11

The baseline is ``checkfirst``, so it does not alter tables that already exist
from the prototype. This migration makes the hardening changes applicable to an
existing database:

* adds ``profiles.token_version`` (used to revoke sessions on password change);
* creates the query indexes added to the SQLAlchemy models.

Both operations are idempotent, so this is also safe on a fresh database where
the baseline already created everything.
"""
from typing import Sequence, Union

from alembic import op

revision: str = "20261211_0002"
down_revision: Union[str, None] = "20261211_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_INDEXES = (
    ("ix_profiles_email", "profiles", "email"),
    ("ix_projects_user_id", "projects", "user_id"),
    ("ix_projects_status", "projects", "status"),
    ("ix_questions_project_id", "questions", "project_id"),
    ("ix_checklist_items_project_id", "checklist_items", "project_id"),
    ("ix_constraints_project_id", "constraints", "project_id"),
    ("ix_consultations_project_id", "consultations", "project_id"),
    ("ix_consultations_developer_id", "consultations", "developer_id"),
    ("ix_consultations_client_id", "consultations", "client_id"),
    ("ix_voice_transcripts_project_id", "voice_transcripts", "project_id"),
    ("ix_voice_transcripts_user_id", "voice_transcripts", "user_id"),
    ("ix_estimator_configs_project_id", "estimator_configs", "project_id"),
    ("ix_feedback_user_id", "feedback", "user_id"),
    ("ix_feedback_status", "feedback", "status"),
    ("ix_feedback_comments_feedback_id", "feedback_comments", "feedback_id"),
    ("ix_feedback_comments_user_id", "feedback_comments", "user_id"),
    ("ix_maintenance_reminders_project_id", "maintenance_reminders", "project_id"),
    ("ix_maintenance_reminders_user_id", "maintenance_reminders", "user_id"),
    ("ix_maintenance_reminders_due_date", "maintenance_reminders", "due_date"),
    ("ix_maintenance_reminders_status", "maintenance_reminders", "status"),
    ("ix_chat_messages_project_id", "chat_messages", "project_id"),
    ("ix_chat_messages_user_id", "chat_messages", "user_id"),
)


def upgrade() -> None:
    op.execute(
        "ALTER TABLE profiles "
        "ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0"
    )
    for name, table, column in _INDEXES:
        op.execute(f'CREATE INDEX IF NOT EXISTS "{name}" ON "{table}" ("{column}")')
    op.execute(
        'CREATE INDEX IF NOT EXISTS "ix_extracted_items_project_category" '
        'ON "extracted_items" ("project_id", "category")'
    )


def downgrade() -> None:
    # Indexes are left in place: some were created by the baseline and are
    # shared with revision 0001.
    op.execute("ALTER TABLE profiles DROP COLUMN IF EXISTS token_version")
