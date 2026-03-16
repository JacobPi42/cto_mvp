from __future__ import annotations

from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class FinancialKpiMonthlyRow:
    month: date
    revenue: float
    cogs: float
    opex: float
    customers: int
    churn_rate: float


def _first_of_month(d: date) -> date:
    return date(d.year, d.month, 1)


def _add_months(d: date, months: int) -> date:
    year = d.year + (d.month - 1 + months) // 12
    month = (d.month - 1 + months) % 12 + 1
    return date(year, month, 1)


def generate_financial_kpi_monthly(seed_months: int = 24, today: date | None = None) -> list[FinancialKpiMonthlyRow]:
    """
    Python replacement for `db/init/001_financial_seed.sql`.

    Generates `seed_months` rows ending at the current month (inclusive).
    """
    if seed_months <= 0:
        return []

    today = today or date.today()
    end_month = _first_of_month(today)
    start_month = _add_months(end_month, -(seed_months - 1))

    rows: list[FinancialKpiMonthlyRow] = []
    for i in range(seed_months):
        month = _add_months(start_month, i)

        revenue = round(120000 + (i * 5200) + ((i % 4) * 2400), 2)
        cogs = round(revenue * (0.42 + ((i % 3) * 0.01)), 2)
        opex = round(38000 + (i * 1100) + ((i % 5) * 900), 2)
        customers = int(820 + (i * 35) + ((i % 6) * 12))
        churn_rate = round(0.028 + ((i % 5) * 0.0015), 4)

        rows.append(
            FinancialKpiMonthlyRow(
                month=month,
                revenue=revenue,
                cogs=cogs,
                opex=opex,
                customers=customers,
                churn_rate=churn_rate,
            )
        )

    return rows

