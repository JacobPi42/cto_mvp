cube(`FinancialKpiMonthly`, {
  sql: `SELECT * FROM financial_kpi_monthly`,

  measures: {
    revenue: {
      sql: `revenue`,
      type: `sum`,
    },
    cogs: {
      sql: `cogs`,
      type: `sum`,
    },
    opex: {
      sql: `opex`,
      type: `sum`,
    },
    grossProfit: {
      sql: `${CUBE.revenue} - ${CUBE.cogs}`,
      type: `number`,
    },
    netProfit: {
      sql: `${CUBE.revenue} - ${CUBE.cogs} - ${CUBE.opex}`,
      type: `number`,
    },
    customers: {
      sql: `customers`,
      type: `max`,
    },
    churnRate: {
      sql: `churn_rate`,
      type: `avg`,
    },
  },

  dimensions: {
    month: {
      sql: `month`,
      type: `time`,
      primaryKey: true,
    },
  },

  dataSource: `default`,
});

