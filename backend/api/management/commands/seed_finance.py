from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db import connection, transaction

from api.fixtures.financial_kpi_monthly import generate_financial_kpi_monthly


CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS financial_kpi_monthly (
  month date PRIMARY KEY,
  revenue numeric(14,2) NOT NULL,
  cogs numeric(14,2) NOT NULL,
  opex numeric(14,2) NOT NULL,
  customers integer NOT NULL,
  churn_rate numeric(6,4) NOT NULL
);
"""

INSERT_SQL = """
INSERT INTO financial_kpi_monthly (month, revenue, cogs, opex, customers, churn_rate)
VALUES (%s, %s, %s, %s, %s, %s)
ON CONFLICT (month) DO NOTHING;
"""


class Command(BaseCommand):
    help = "Seeds the finance demo KPI dataset for Cube.js (financial_kpi_monthly)."

    def add_arguments(self, parser):
        parser.add_argument("--months", type=int, default=24, help="How many months (ending at current month).")

    def handle(self, *args, **options):
        months = int(options["months"])
        rows = generate_financial_kpi_monthly(seed_months=months)

        self.stdout.write(self.style.WARNING(f"Seeding finance KPI data ({len(rows)} rows)…"))

        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute(CREATE_TABLE_SQL)

                inserted = 0
                for r in rows:
                    cursor.execute(
                        INSERT_SQL,
                        [r.month, r.revenue, r.cogs, r.opex, r.customers, r.churn_rate],
                    )
                    inserted += int(cursor.rowcount or 0)

        self.stdout.write(self.style.SUCCESS(f"Finance KPI seed complete (inserted {inserted})."))

