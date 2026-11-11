# Active Context

## Current Focus
- **Maintenance & Optimization**:
    - Dependency updates (React 19, Firebase 12).
    - Bug fixes (Asset cost calculation, Mobile inputs).
    - Code quality improvements (Refactoring, Transaction History cleanup).

## Recent Changes
- **Features Added**:
    - **Expandable Period Statement Transactions**: Added accordion-style expandable transaction records for each statement period in [CreditCardStatements.jsx](file:///c:/Users/eymen/Desktop/Cebim/src/components/stats/CreditCardStatements.jsx) under Wallet Analysis. Periods are collapsed by default and expand on click with single-payment expenses, active installment installments (with current/total installment badge), and refund/income transactions.
    - **Active Asset Market Data Filtering**: Filtered market data price fetching to only query assets with open positions (`totalAmount > 0`), avoiding redundant network calls and cache clutter for closed/sold-out funds and stocks.
    - **Credit Card Next Statement Postpone**: Added `postponeToNextStatement` flag for credit card transactions that occur late on cut-off days (e.g. pending provision) to shift their statement period and available limit to the next period.
    - **Centralized Credit Card Statement Utilities**: Created `src/utils/creditCardUtils.js` for unified period and installment math.
    - **Withholding Tax**: Optional 17.5% tax calculation for funds.
    - **Silver Support**: Added 'Gram Gümüş' and other precious metals.
    - **TradingView API**: Migrated BIST stock pricing logic from delayed Midas API to live TradingView Scanner.
    - **Transaction History**: Added manual delete capability for fixing data anomalies.
    - **Statistics**: Monthly P/L trends, Average holding period.
- **Documentation**:
    - Updated `README.md` with current feature set.
    - Updated `Memory Bank` to reflect current project state.

## Next Steps
- Monitor user feedback on new tax features.
- Potential future upgrades:
    - Tailwind CSS v4 migration (currently held back).
    - Advanced portfolio analytics.
    - Multi-currency deep support.

## Active Decisions
- **Dependencies**: Decided to stick with Tailwind v3.4 for now to avoid major migration overhead while updating all other packages to latest.
- **Data Consistency**: Implemented "period-aware" deletion to ensure cost basis remains accurate when removing transactions.
