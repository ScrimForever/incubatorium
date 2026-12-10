"""usuario_nome_completo

Junta `nome` e `sobrenome` do usuário num único `nome_completo`.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-09 00:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0003"
down_revision: str | Sequence[str] | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "user", sa.Column("nome_completo", sa.String(length=511), nullable=True)
    )
    # concat_ws ignora nulos; NULLIF devolve nulo quando os dois estavam vazios.
    op.execute(
        """
        UPDATE "user"
        SET nome_completo = NULLIF(
            concat_ws(' ', NULLIF(trim(nome), ''), NULLIF(trim(sobrenome), '')),
            ''
        )
        """
    )
    op.drop_column("user", "sobrenome")
    op.drop_column("user", "nome")


def downgrade() -> None:
    op.add_column("user", sa.Column("nome", sa.String(length=255), nullable=True))
    op.add_column("user", sa.Column("sobrenome", sa.String(length=255), nullable=True))
    # Primeira palavra vira o nome; o resto, o sobrenome.
    op.execute(
        """
        UPDATE "user"
        SET nome = left(split_part(trim(nome_completo), ' ', 1), 255),
            sobrenome = left(NULLIF(
                trim(substr(trim(nome_completo),
                            length(split_part(trim(nome_completo), ' ', 1)) + 1)),
                ''
            ), 255)
        WHERE nome_completo IS NOT NULL
        """
    )
    op.drop_column("user", "nome_completo")
