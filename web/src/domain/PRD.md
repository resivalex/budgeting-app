# Feature: Domain Services

## Overview

Business logic layer providing domain services for the budgeting application.

## Transaction Type Derivation (Canonical Source)

Each transaction's type is derived from its accounts alone. An empty account is the outside world.

- **Income**: `account_from` is empty.
- **Expense**: `account_to` is empty.
- **Transfer**: both accounts are set.

Both accounts are never empty: moving a budget without money is a `reallocations` part. On the outside side the bucket is the budget; on an own account side it is where the money is kept (`default` unless set).

An income is one of two kinds:

- **Refund**: `bucket_from` is the budget the money returns to.
- **New money** (a gift, a sale, cashback): `bucket_from` is `default`, `bucket_to` is the envelope it is put into.

## Key Business Rules

### Synchronization

The app stays in sync with the remote backend while remaining fully usable offline. If the server data has been reset, the local database is automatically rebuilt from the remote source. A forced refresh can also be triggered on demand (e.g. after a render failure).

### Budget Spending Calculation

Spent = expenses minus refunds. An expense counts on its `bucket_to`, a refund reduces its `bucket_from`, new money and a transfer change nothing. `reallocations` parts split the amount between budgets. Unassigned transactions appear in a "Другое" (Other) group. Transactions in unsupported currencies are listed in the budget but excluded from amount totals.

### Envelopes

- An expense is paid by the envelope of its budget. When `bucket_from` names another envelope, that one pays the whole amount, and the parts split only the budgets.
- An account bound to an envelope wins over any bucket the record names.
- Every record is converted at the rates of its own month.

See [Envelopes PRD](../components/Envelopes/PRD.md) for plans and transfers.

### Months and Time Zones

`cfg:time_zones` lists where the family lived. A month starts at 00:00 of the 1st in that zone and lasts until the next month starts, so every record is in exactly one month on every phone. Without the setting the phone's zone is used. The transaction list and forms show the phone's time.

### Transaction Form

See [TransactionForm PRD](../components/TransactionForm/PRD.md) for form-to-schema mapping rules.

### Transaction Filtering

Text search supports mistyped input via cross-layout (English/Russian keyboard) matching. Account filter matches against both `account_from` and `account_to`; bucket filter matches against both `bucket_from` and `bucket_to`.
