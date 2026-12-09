"""questionario_avaliador_historico

Histórico por avaliador: entrada/saída da seleção e cada avaliação salva.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-08 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "questionario_avaliador_historico",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("questionario_id", sa.Integer(), nullable=False),
        sa.Column("avaliador_email", sa.String(length=255), nullable=False),
        sa.Column(
            "acao",
            sa.Enum(
                "adicionado",
                "removido",
                "avaliacao",
                "decisao",
                name="acaoavaliadorenum",
            ),
            nullable=False,
        ),
        sa.Column(
            "json_questionario", postgresql.JSONB(astext_type=sa.Text()), nullable=True
        ),
        sa.Column(
            "status_questionario",
            postgresql.ENUM(name="statusenum", create_type=False),
            nullable=True,
        ),
        sa.Column("criado_por", sa.String(length=255), nullable=False),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["questionario_id"], ["questionario.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_questionario_avaliador_historico_questionario_id"),
        "questionario_avaliador_historico",
        ["questionario_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_questionario_avaliador_historico_avaliador_email"),
        "questionario_avaliador_historico",
        ["avaliador_email"],
        unique=False,
    )
    # Quem já estava selecionado entra no histórico como "adicionado".
    op.execute(
        """
        INSERT INTO questionario_avaliador_historico
            (questionario_id, avaliador_email, acao, criado_por, criado_em)
        SELECT questionario_id, avaliador_email, 'adicionado', criado_por, criado_em
        FROM questionario_avaliador
        """
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_questionario_avaliador_historico_avaliador_email"),
        table_name="questionario_avaliador_historico",
    )
    op.drop_index(
        op.f("ix_questionario_avaliador_historico_questionario_id"),
        table_name="questionario_avaliador_historico",
    )
    op.drop_table("questionario_avaliador_historico")
    sa.Enum(name="acaoavaliadorenum").drop(op.get_bind(), checkfirst=True)
