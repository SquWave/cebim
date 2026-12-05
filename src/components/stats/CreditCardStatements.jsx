import React, { useMemo, useState } from 'react';
import { CreditCard, ChevronDown, ChevronRight, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { getPeriodForDate, getPeriodBounds, getTransactionPeriod, isTransactionInPeriod, getInstallmentContribution } from '../../utils/creditCardUtils';

const CreditCardStatements = ({ transactions = [], accounts = [], privacyMode = false }) => {
    const [expandedCard, setExpandedCard] = useState(null);
    const [expandedPeriods, setExpandedPeriods] = useState(new Set());

    const togglePeriod = (periodKey) => {
        setExpandedPeriods(prev => {
            const next = new Set(prev);
            if (next.has(periodKey)) {
                next.delete(periodKey);
            } else {
                next.add(periodKey);
            }
            return next;
        });
    };

    const creditCards = accounts.filter(a => a.type === 'credit_card');

    // Find how many future periods we need for installments
    const getMaxFuturePeriods = (cardTxs, currentPeriodDef, statementDay) => {
        let maxFuture = 0;
        
        cardTxs.forEach(t => {
            const iCount = Number(t.installmentCount) || 1;
            if (iCount <= 1) return;

            const txPeriodDef = getTransactionPeriod(t, statementDay);
            const monthsSinceTx = (currentPeriodDef.year - txPeriodDef.year) * 12 +
                                  (currentPeriodDef.month - txPeriodDef.month);

            const remaining = iCount - monthsSinceTx - 1;
            if (remaining > maxFuture) {
                maxFuture = remaining;
            }
        });
        return Math.min(maxFuture, 12); // Cap at 12 future periods
    };

    // Build period data
    const cardData = useMemo(() => {
        const result = {};
        const today = new Date();

        creditCards.forEach(card => {
            const statementDay = parseInt(card.statementDay) || 1;
            const limit = Number(card.creditLimit) || 0;
            const cardTxs = transactions.filter(t => t.accountId === card.id && t.type === 'expense');

            // Current period
            const currentPeriodDef = getPeriodForDate(today, statementDay);

            // How many future periods needed for installments
            const futurePeriodCount = getMaxFuturePeriods(cardTxs, currentPeriodDef, statementDay);

            // Build all periods: future + current + 12 past
            const allPeriods = [];

            // Future periods (for installments)
            for (let i = futurePeriodCount; i >= 1; i--) {
                let fMonth = currentPeriodDef.month + i;
                let fYear = currentPeriodDef.year;
                while (fMonth > 11) { fMonth -= 12; fYear++; }
                const pDef = { month: fMonth, year: fYear };
                const bounds = getPeriodBounds(pDef, statementDay);
                allPeriods.push({ start: bounds.start, end: bounds.end, periodDef: pDef, type: 'future' });
            }

            // Current period
            const currentBounds = getPeriodBounds(currentPeriodDef, statementDay);
            allPeriods.push({ start: currentBounds.start, end: currentBounds.end, periodDef: currentPeriodDef, type: 'current' });

            // Past periods (up to 12)
            for (let i = 1; i <= 12; i++) {
                let pMonth = currentPeriodDef.month - i;
                let pYear = currentPeriodDef.year;
                while (pMonth < 0) { pMonth += 12; pYear--; }
                const pDef = { month: pMonth, year: pYear };
                const bounds = getPeriodBounds(pDef, statementDay);
                allPeriods.push({ start: bounds.start, end: bounds.end, periodDef: pDef, type: 'past' });
            }

            // Calculate amounts for each period
            const periodData = allPeriods.map(period => {
                // Single-payment expenses in this period
                const singleTxs = cardTxs.filter(
                    t => (Number(t.installmentCount) || 1) <= 1 && isTransactionInPeriod(t, period.periodDef, statementDay)
                );
                const singleTotal = singleTxs.reduce((sum, t) => sum + Number(t.amount), 0);

                // Installment contributions
                const installmentItems = [];
                let installmentTotal = 0;
                cardTxs.forEach(t => {
                    const iCount = Number(t.installmentCount) || 1;
                    if (iCount > 1) {
                        const contrib = getInstallmentContribution(t, period.periodDef, statementDay);
                        if (contrib > 0) {
                            installmentTotal += contrib;
                            const txPeriodDef = getTransactionPeriod(t, statementDay);
                            const monthsDiff = (period.periodDef.year - txPeriodDef.year) * 12 +
                                              (period.periodDef.month - txPeriodDef.month);
                            const currentInstallment = monthsDiff + 1;
                            installmentItems.push({
                                ...t,
                                periodAmount: contrib,
                                isInstallment: true,
                                currentInstallment,
                                totalInstallments: iCount
                            });
                        }
                    }
                });

                // Incomes (refunds) in this period
                const incomeTxs = transactions.filter(
                    t => t.accountId === card.id && t.type === 'income' && isTransactionInPeriod(t, period.periodDef, statementDay)
                );
                const periodIncome = incomeTxs.reduce((sum, t) => sum + Number(t.amount), 0);

                // Combine all transactions that belong to / affect this statement period
                const periodTransactions = [
                    ...singleTxs.map(t => ({
                        ...t,
                        periodAmount: Number(t.amount),
                        isInstallment: false
                    })),
                    ...installmentItems,
                    ...incomeTxs.map(t => ({
                        ...t,
                        periodAmount: Number(t.amount),
                        isInstallment: false
                    }))
                ];

                // Sort transactions by date descending (newest first)
                periodTransactions.sort((a, b) => new Date(b.date) - new Date(a.date));

                const total = Math.round((singleTotal + installmentTotal - periodIncome) * 100) / 100;

                const startStr = period.start.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
                const endStr = period.end.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
                const periodKey = `${card.id}-${period.periodDef.year}-${period.periodDef.month}`;

                return {
                    ...period,
                    key: periodKey,
                    label: `${startStr} – ${endStr}`,
                    total,
                    singleTotal: Math.round(singleTotal * 100) / 100,
                    installmentTotal: Math.round(installmentTotal * 100) / 100,
                    incomeTotal: Math.round(periodIncome * 100) / 100,
                    txCount: periodTransactions.length,
                    transactions: periodTransactions,
                    isCurrent: period.type === 'current',
                    isFuture: period.type === 'future'
                };
            });

            // Filter: keep current + future with amounts + past with amounts + 2 empty past for context
            const filtered = [];
            let emptyPastCount = 0;
            periodData.forEach(p => {
                if (p.isCurrent || p.isFuture) {
                    filtered.push(p);
                } else if (p.total > 0) {
                    filtered.push(p);
                    emptyPastCount = 0; // reset after a filled period
                } else {
                    emptyPastCount++;
                    if (emptyPastCount <= 2) filtered.push(p);
                }
            });

            // Average spending (past only, non-zero)
            const pastTotals = periodData.filter(p => p.type === 'past' && p.total > 0).map(p => p.total);
            const avgSpending = pastTotals.length > 0 ? pastTotals.reduce((a, b) => a + b, 0) / pastTotals.length : 0;

            result[card.id] = { periods: filtered, avgSpending, limit };
        });

        return result;
    }, [creditCards, transactions]);

    if (creditCards.length === 0) return null;

    const getTrendIcon = (current, avg) => {
        if (avg === 0 || current === 0) return <Minus className="w-3 h-3 text-slate-500" />;
        if (current > avg * 1.1) return <TrendingUp className="w-3 h-3 text-rose-400" />;
        if (current < avg * 0.9) return <TrendingDown className="w-3 h-3 text-emerald-400" />;
        return <Minus className="w-3 h-3 text-slate-500" />;
    };

    return (
        <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden">
            <div className="p-4 border-b border-slate-700 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-purple-400" />
                <h3 className="text-lg font-semibold text-white">Kart Ekstreleri</h3>
            </div>

            <div className="divide-y divide-slate-700">
                {creditCards.map(card => {
                    const data = cardData[card.id];
                    if (!data) return null;
                    const { periods, avgSpending, limit } = data;
                    const isExpanded = expandedCard === card.id;
                    const currentPeriod = periods.find(p => p.isCurrent);

                    return (
                        <div key={card.id}>
                            <button
                                onClick={() => setExpandedCard(isExpanded ? null : card.id)}
                                className="w-full flex items-center justify-between p-4 hover:bg-slate-700/50 transition-colors"
                            >
                                <div className="flex items-center gap-3">
                                    {isExpanded
                                        ? <ChevronDown className="w-4 h-4 text-slate-400" />
                                        : <ChevronRight className="w-4 h-4 text-slate-400" />
                                    }
                                    <div className="text-left">
                                        <div className="font-medium text-white">{card.name}</div>
                                        <div className="text-[11px] text-slate-500">
                                            Limit: {privacyMode ? '₺***' : formatCurrency(limit)} • Kesim: {card.statementDay}. gün
                                        </div>
                                    </div>
                                </div>
                                {currentPeriod && (
                                    <div className="text-right">
                                        <div className="text-sm font-semibold text-purple-400">
                                            {privacyMode ? '₺***' : formatCurrency(currentPeriod.total)}
                                        </div>
                                        <div className="text-[10px] text-slate-500">bu dönem</div>
                                    </div>
                                )}
                            </button>

                            {isExpanded && (
                                <div className="bg-slate-900/30 border-t border-slate-700">
                                    {avgSpending > 0 && (
                                        <div className="px-4 py-2 bg-slate-900/50 border-b border-slate-700/50 flex items-center justify-between">
                                            <span className="text-[11px] text-slate-500">Ortalama dönem harcaması</span>
                                            <span className="text-[11px] text-slate-400 font-medium">
                                                {privacyMode ? '₺***' : formatCurrency(avgSpending)}
                                            </span>
                                        </div>
                                    )}

                                    {periods.map((period, idx) => {
                                        const barWidth = limit > 0 ? Math.min((period.total / limit) * 100, 100) : 0;
                                        const isPeriodExpanded = expandedPeriods.has(period.key);

                                        return (
                                            <div
                                                key={period.key || idx}
                                                className="border-b border-slate-700/50 last:border-0"
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => togglePeriod(period.key)}
                                                    className={`w-full relative py-3 px-4 pl-6 text-left transition-colors hover:bg-slate-700/40 flex items-center justify-between cursor-pointer ${
                                                        period.isCurrent ? 'bg-purple-500/5' :
                                                        period.isFuture ? 'bg-blue-500/5' : ''
                                                    }`}
                                                >
                                                    <div
                                                        className={`absolute left-0 top-0 bottom-0 opacity-[0.04] pointer-events-none ${
                                                            period.isCurrent ? 'bg-purple-400' :
                                                            period.isFuture ? 'bg-blue-400' : 'bg-slate-400'
                                                        }`}
                                                        style={{ width: `${barWidth}%` }}
                                                    />

                                                    <div className="relative flex items-center gap-2.5">
                                                        <div className="text-slate-400 shrink-0">
                                                            {isPeriodExpanded ? (
                                                                <ChevronDown className="w-3.5 h-3.5" />
                                                            ) : (
                                                                <ChevronRight className="w-3.5 h-3.5" />
                                                            )}
                                                        </div>
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                {period.isCurrent && (
                                                                    <span className="text-[9px] font-bold text-purple-400 bg-purple-500/20 px-1.5 py-0.5 rounded">GÜNCEL</span>
                                                                )}
                                                                {period.isFuture && (
                                                                    <span className="text-[9px] font-bold text-blue-400 bg-blue-500/20 px-1.5 py-0.5 rounded">GELECEK</span>
                                                                )}
                                                                <span className={`text-sm ${
                                                                    period.isCurrent ? 'text-purple-300 font-medium' :
                                                                    period.isFuture ? 'text-blue-300 font-medium' : 'text-slate-300'
                                                                }`}>
                                                                    {period.label}
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center gap-2 mt-0.5">
                                                                <span className="text-[10px] text-slate-500">
                                                                    {period.txCount > 0 ? `${period.txCount} işlem` : 'İşlem yok'}
                                                                </span>
                                                                {period.installmentTotal > 0 && (
                                                                    <span className="text-[10px] text-purple-400/70">
                                                                        • Taksit: {privacyMode ? '₺***' : formatCurrency(period.installmentTotal)}
                                                                    </span>
                                                                )}
                                                                {period.incomeTotal > 0 && (
                                                                    <span className="text-[10px] text-emerald-400/70">
                                                                        • İade/Gelir: {privacyMode ? '₺***' : formatCurrency(period.incomeTotal)}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="relative flex items-center gap-2">
                                                        {!period.isCurrent && !period.isFuture && getTrendIcon(period.total, avgSpending)}
                                                        <span className={`text-sm font-semibold ${
                                                            period.total === 0 ? 'text-slate-600' :
                                                            period.isCurrent ? 'text-purple-400' :
                                                            period.isFuture ? 'text-blue-400' : 'text-slate-300'
                                                        }`}>
                                                            {period.total === 0 ? '–' : (privacyMode ? '₺***' : formatCurrency(period.total))}
                                                        </span>
                                                    </div>
                                                </button>

                                                {/* Accordion: Dönem İşlemleri Listesi */}
                                                {isPeriodExpanded && (
                                                    <div className="bg-slate-950/40 border-t border-slate-700/40 px-4 py-2">
                                                        {period.transactions.length === 0 ? (
                                                            <div className="text-xs text-slate-500 py-3 text-center">
                                                                Bu döneme ait kayıt bulunmuyor.
                                                            </div>
                                                        ) : (
                                                            <div className="divide-y divide-slate-800/60">
                                                                {period.transactions.map((tx, txIdx) => (
                                                                    <div
                                                                        key={tx.id ? `${tx.id}-${txIdx}` : txIdx}
                                                                        className="py-2.5 first:pt-1.5 last:pb-1.5 flex items-center justify-between gap-3"
                                                                    >
                                                                        <div className="min-w-0">
                                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                                <span className="text-xs font-medium text-slate-200 truncate">
                                                                                    {tx.category || (tx.type === 'income' ? 'Gelir / İade' : 'Harcama')}
                                                                                </span>
                                                                                {tx.isInstallment && (
                                                                                    <span className="text-[10px] font-medium text-purple-400 bg-purple-500/10 border border-purple-500/20 px-1.5 py-0.5 rounded">
                                                                                        {tx.currentInstallment}/{tx.totalInstallments} Taksit
                                                                                    </span>
                                                                                )}
                                                                                {tx.postponeToNextStatement && (
                                                                                    <span className="text-[10px] font-medium text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded">
                                                                                        Sonraki Ekstre
                                                                                    </span>
                                                                                )}
                                                                                {tx.includeInPreviousStatement && (
                                                                                    <span className="text-[10px] font-medium text-sky-400 bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.5 rounded">
                                                                                        Önceki Ekstre
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                                                                                <span>{new Date(tx.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                                                                                {tx.description && (
                                                                                    <>
                                                                                        <span>•</span>
                                                                                        <span className="text-slate-400 truncate max-w-[200px] sm:max-w-xs">{tx.description}</span>
                                                                                    </>
                                                                                )}
                                                                            </div>
                                                                        </div>

                                                                        <div className="text-right shrink-0">
                                                                            <div className={`text-xs font-semibold ${
                                                                                tx.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                                                                            }`}>
                                                                                {tx.type === 'income' ? '+' : '-'}{privacyMode ? '₺***' : formatCurrency(tx.periodAmount)}
                                                                            </div>
                                                                            {tx.isInstallment && (tx.totalWithInterest || tx.amount) && (
                                                                                <div className="text-[10px] text-slate-500">
                                                                                    Toplam: {privacyMode ? '₺***' : formatCurrency(tx.totalWithInterest || tx.amount)}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default CreditCardStatements;
