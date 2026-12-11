import enum
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    false,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column
from src.domain.models.base import Base
from src.domain.models.mixin import MixinDate


class StatusEnum(str, enum.Enum):
    __tablename__ = "status_questionario"

    iniciado = "iniciado"
    pendente = "pendente"
    aguardando_aprovacao = "aguardando_aprovacao"
    aprovado = "aprovado"
    rejeitado = "rejeitado"


class AcaoAvaliadorEnum(str, enum.Enum):
    adicionado = "adicionado"
    removido = "removido"
    avaliacao = "avaliacao"
    # Avaliação que levou o questionário a `aprovado` ou `rejeitado`.
    decisao = "decisao"


class Questionario(Base, MixinDate):
    __tablename__ = "questionario"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, nullable=False, autoincrement=True
    )
    usuario_email: Mapped[str] = mapped_column(String(255), nullable=False)
    status_questionario: Mapped[str] = mapped_column(Enum(StatusEnum), nullable=False)
    json_questionario: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=True)
    decidido_por: Mapped[str | None] = mapped_column(String(255), nullable=True)
    decidido_em: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    motivo_decisao: Mapped[str | None] = mapped_column(Text, nullable=True)
    avaliado_admin: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )


class QuestionarioHistorico(Base):
    __tablename__ = "questionario_historico"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    questionario_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("questionario.id"), nullable=False, index=True
    )
    usuario_email: Mapped[str] = mapped_column(String(255), nullable=False)
    json_questionario: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=True)
    status_questionario: Mapped[str] = mapped_column(Enum(StatusEnum), nullable=False)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class QuestionarioAvaliador(Base, MixinDate):
    """Avaliadores (consultores) selecionados para um questionário.

    Um novo envio não apaga a seleção anterior: marca `apagado` e grava outra.
    Só pode haver uma linha não apagada por avaliador no questionário."""

    __tablename__ = "questionario_avaliador"
    __table_args__ = (
        Index(
            "uq_questionario_avaliador",
            "questionario_id",
            "avaliador_email",
            unique=True,
            postgresql_where=text("NOT apagado"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    questionario_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("questionario.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    avaliador_email: Mapped[str] = mapped_column(
        String(255), nullable=False, index=True
    )
    apagado: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )


class QuestionarioAvaliadorHistorico(Base):
    """Trilha por avaliador: entrada na seleção e cada avaliação salva.

    Nada é removido: um novo envio marca `apagado` nos registros dos envios anteriores."""

    __tablename__ = "questionario_avaliador_historico"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    questionario_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("questionario.id"), nullable=False, index=True
    )
    avaliador_email: Mapped[str] = mapped_column(
        String(255), nullable=False, index=True
    )
    acao: Mapped[str] = mapped_column(Enum(AcaoAvaliadorEnum), nullable=False)
    # Snapshot da avaliação; só preenchido quando `acao` é `avaliacao`.
    json_questionario: Mapped[dict[str, Any] | None] = mapped_column(
        JSONB, nullable=True
    )
    status_questionario: Mapped[str | None] = mapped_column(
        Enum(StatusEnum), nullable=True
    )
    apagado: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )
    criado_por: Mapped[str] = mapped_column(String(255), nullable=False)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
