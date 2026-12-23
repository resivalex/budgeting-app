# Feature: Domain Services

## Overview

Business logic layer providing domain services for the budgeting application.

## Transaction Type Derivation (Canonical Source)

Each transaction's type is derived from its accounts alone. An empty account is the outside world.

- **Income**: `account_from` is empty.
- **Expense**: `account_to` is empty.
- **Transfer**: both accounts are set.

Both accounts are never empty: moving a budget without money is a `reallocations` part. On the outside side the bucket is the budget; on an own account side it is where the money is kept (`default` unless set).

## Key Business Rules

### Synchronization

The app stays in sync with the remote backend while remaining fully usable offline. If the server data has been reset, the local database is automatically rebuilt from the remote source. A forced refresh can also be triggered on demand (e.g. after a render failure).

### Budget Spending Calculation

Spending is determined purely by `bucket_from`/`bucket_to` fields: `bucket_to` matching a budget increases its spent amount, `bucket_from` matching reduces it. A single transaction can affect two budgets simultaneously (e.g., a transfer between tracked buckets). Unassigned transactions appear in a "Другое" (Other) group. Transactions in unsupported currencies are listed in the budget but excluded from amount totals.

The shared implementation model is a bucket posting: every transaction produces one negative posting from `bucket_from` and one positive posting to `bucket_to`. Budget totals and bucket balances use those postings instead of reimplementing the debit/credit rule.

### Transaction Form

See [TransactionForm PRD](../components/TransactionForm/PRD.md) for form-to-schema mapping rules.

### Transaction Filtering

Text search supports mistyped input via cross-layout (English/Russian keyboard) matching. Account filter matches against both `account_from` and `account_to`; bucket filter matches against both `bucket_from` and `bucket_to`.
