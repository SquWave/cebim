/**
 * Credit Card Statement & Period Utilities
 */

/**
 * Returns the statement period { month, year } for a given date and statementDay.
 * (0-indexed month: 0 = Jan, 11 = Dec)
 */
export const getPeriodForDate = (date, statementDay) => {
    const d = new Date(date);
    const day = parseInt(statementDay) || 1;
    const m = d.getMonth();
    const y = d.getFullYear();
    const lastDay = new Date(y, m + 1, 0).getDate();
    const actualDay = Math.min(day, lastDay);

    if (d.getDate() <= actualDay) {
        return { month: m, year: y };
    } else {
        let nextM = m + 1;
        let nextY = y;
        if (nextM > 11) { nextM = 0; nextY++; }
        return { month: nextM, year: nextY };
    }
};

/**
 * Returns { start, end } Date objects for a given periodDef { month, year } and statementDay.
 */
export const getPeriodBounds = (periodDef, statementDay) => {
    const day = parseInt(statementDay) || 1;
    const { month, year } = periodDef;

    const endLastDay = new Date(year, month + 1, 0).getDate();
    const endTargetDay = Math.min(day, endLastDay);
    const end = new Date(year, month, endTargetDay, 23, 59, 59, 999);

    let startMonth = month - 1;
    let startYear = year;
    if (startMonth < 0) { startMonth = 11; startYear--; }
    
    const startLastDay = new Date(startYear, startMonth + 1, 0).getDate();
    const startTargetDay = Math.min(day, startLastDay);
    const start = new Date(startYear, startMonth, startTargetDay + 1, 0, 0, 0, 0);

    return { start, end };
};

/**
 * Returns the effective statement period { month, year } for a transaction.
 * - If tx.postponeToNextStatement is true, the period is shifted forward by 1 month.
 * - If tx.includeInPreviousStatement is true, the period is shifted backward by 1 month.
 */
export const getTransactionPeriod = (tx, statementDay) => {
    const basePeriod = getPeriodForDate(tx.date, statementDay);
    if (tx.postponeToNextStatement) {
        let nextM = basePeriod.month + 1;
        let nextY = basePeriod.year;
        if (nextM > 11) { nextM = 0; nextY++; }
        return { month: nextM, year: nextY };
    }
    if (tx.includeInPreviousStatement) {
        let prevM = basePeriod.month - 1;
        let prevY = basePeriod.year;
        if (prevM < 0) { prevM = 11; prevY--; }
        return { month: prevM, year: prevY };
    }
    return basePeriod;
};

/**
 * Checks if a transaction belongs to a given periodDef { month, year }.
 */
export const isTransactionInPeriod = (tx, periodDef, statementDay) => {
    if (!periodDef) return false;
    const txPeriod = getTransactionPeriod(tx, statementDay);
    return txPeriod.month === periodDef.month && txPeriod.year === periodDef.year;
};

/**
 * Calculates installment contribution for a specific period { month, year }.
 */
export const getInstallmentContribution = (tx, periodDef, statementDay) => {
    const iCount = Number(tx.installmentCount) || 1;
    if (iCount <= 1) return 0;

    const totalAmt = Number(tx.totalWithInterest) || Number(tx.amount);
    const perInstallment = Number(tx.installmentAmount) || (totalAmt / iCount);
    
    const txPeriodDef = getTransactionPeriod(tx, statementDay);

    const monthsDiff = (periodDef.year - txPeriodDef.year) * 12 +
                      (periodDef.month - txPeriodDef.month);

    if (monthsDiff < 0 || monthsDiff >= iCount) return 0;
    return perInstallment;
};

