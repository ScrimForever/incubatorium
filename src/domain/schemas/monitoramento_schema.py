from pydantic import BaseModel, field_validator
from src.domain.models.questionario import StatusEnum
from src.domain.schemas.mixindate_schema import MixinCriadoSchema
from src.domain.schemas.questionario_schema import validar_notas


class MonitoramentoBaseSchema(BaseModel):
    status_monitoramento: StatusEnum


class MonitoramentoInputSchema(MonitoramentoBaseSchema):
    json_monitoramento: dict | None = None

    @field_validator("json_monitoramento")
    @classmethod
    def _notas_de_1_a_5(cls, valor: dict | None) -> dict | None:
        validar_notas(valor)
        return valor


class MonitoramentoOutputSchema(MonitoramentoBaseSchema, MixinCriadoSchema):
    json_monitoramento: dict | None = None
    id: int
