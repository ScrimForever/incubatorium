"""questionario_avaliador_apagado

Apagado lógico em `questionario_avaliador` e `questionario_avaliador_historico`:
um novo envio aos avaliadores marca os registros anteriores em vez de removê-los.
A unicidade por avaliador passa a valer só entre as linhas não apagadas.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-11 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0005"
down_revision: str | Sequence[str] | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABELAS = ("questionario_avaliador", "questionario_avaliador_historico")


def upgrade() -> None:
    for tabela in TABELAS:
        op.add_column(
            tabela,
            sa.Column(
                "apagado", sa.Boolean(), server_default=sa.false(), nullable=False
            ),
        )
    op.drop_constraint(
        "uq_questionario_avaliador", "questionario_avaliador", type_="unique"
    )
    op.create_index(
        "uq_questionario_avaliador",
        "questionario_avaliador",
        ["questionario_id", "avaliador_email"],
        unique=True,
        postgresql_where=sa.text("NOT apagado"),
    )


def downgrade() -> None:
    # As linhas apagadas violariam a unicidade antiga; o downgrade as descarta.
    op.execute("DELETE FROM questionario_avaliador WHERE apagado")
    op.drop_index("uq_questionario_avaliador", table_name="questionario_avaliador")
    op.create_unique_constraint(
        "uq_questionario_avaliador",
        "questionario_avaliador",
        ["questionario_id", "avaliador_email"],
    )
    for tabela in TABELAS:
        op.drop_column(tabela, "apagado")
