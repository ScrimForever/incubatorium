"""monitoramento

Tabela `monitoramento`: os campos de `questionario`, com `status_monitoramento`
e `json_monitoramento`. Reaproveita o tipo `statusenum` já existente.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-10 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0004"
down_revision: str | Sequence[str] | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "monitoramento",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("usuario_email", sa.String(length=255), nullable=False),
        sa.Column(
            "status_monitoramento",
            postgresql.ENUM(name="statusenum", create_type=False),
            nullable=False,
        ),
        sa.Column(
            "json_monitoramento",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
        sa.Column("decidido_por", sa.String(length=255), nullable=True),
        sa.Column("decidido_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column("motivo_decisao", sa.Text(), nullable=True),
        sa.Column(
            "avaliado_admin",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column("criado_por", sa.String(length=255), nullable=False),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("atualizado_em", sa.DateTime(timezone=True), nullable=True),
        sa.Column("atualizado_por", sa.String(length=255), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("monitoramento")
