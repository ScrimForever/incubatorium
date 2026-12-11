from datetime import datetime
from typing import Any

from sqlalchemy import Boolean, DateTime, Enum, Integer, String, Text, false
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column
from src.domain.models.base import Base
from src.domain.models.mixin import MixinDate
from src.domain.models.questionario import StatusEnum


class Monitoramento(Base, MixinDate):
    """Mesmos campos do questionário, com `status_monitoramento` e `json_monitoramento`."""

    __tablename__ = "monitoramento"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, nullable=False, autoincrement=True
    )
    usuario_email: Mapped[str] = mapped_column(String(255), nullable=False)
    status_monitoramento: Mapped[str] = mapped_column(Enum(StatusEnum), nullable=False)
    json_monitoramento: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=True)
    decidido_por: Mapped[str | None] = mapped_column(String(255), nullable=True)
    decidido_em: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    motivo_decisao: Mapped[str | None] = mapped_column(Text, nullable=True)
    avaliado_admin: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )
