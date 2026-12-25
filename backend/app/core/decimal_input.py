"""Utilitário para normalizar/validar entrada decimal.
"""
from decimal import Decimal, InvalidOperation
from typing import Any


def parse_decimal_input(value: Any) -> Decimal:
    """Aceita número ou string com ponto/vírgula (ex.: 1,5 · 1.5 · 1.234,56)."""
    if value is None or value == "":
        raise ValueError("Valor numérico inválido")
    if isinstance(value, Decimal):
        return value
    if isinstance(value, (int, float)):
        return Decimal(str(value))

    s = str(value).strip()
    if not s:
        raise ValueError("Valor numérico inválido")

    last_comma = s.rfind(",")
    last_dot = s.rfind(".")

    if last_comma >= 0 and last_dot >= 0:
        normalized = s.replace(".", "").replace(",", ".") if last_comma > last_dot else s.replace(",", "")
    elif last_comma >= 0:
        normalized = s.replace(",", ".")
    else:
        normalized = s

    try:
        return Decimal(normalized)
    except InvalidOperation as exc:
        raise ValueError("Valor numérico inválido") from exc
