# Feature: Domain Services

## Overview

Business logic layer providing domain services for the budgeting application.

## Transaction Type Derivation (Canonical Source)

Each transaction's type is derived from its accounts alone. An empty account is the outside world.

- **Income**: `account_from` is empty.
- **Expense**: `account_to` is empty.
- **Transfer**: both accounts are set.

One rule for money in accounts and in envelopes, for transactions, their parts and moves alike: it leaves the `from` side and comes to the `to` side, and an empty side is the outside world. The sum of all envelopes always equals the sum of all accounts.

- An expense: `bucket_from` is the envelope that pays (its budget), `bucket_to` is empty.
- An income: `bucket_from` is empty, `bucket_to` is the envelope that gets the money.
- A transfer: the envelopes of its accounts, usually the wallet (`default`) on both sides.
- A part (`reallocations`): its own envelope pays or gets its share directly, the other side is empty as in the transaction itself. The transaction's own envelope has the rest: the total minus the parts, always above zero.
- Both accounts are never empty: moving money between envelopes alone is a move.
- `default` always means the wallet. A record names an envelope bound to accounts on the side of such an account and nowhere else.

An income is one of two kinds:

- **Refund** (`refund: true`): the envelope spent less.
- **New money** (a gift, a sale, cashback): no mark, lowers no spending. Balances don't depend on the mark.

## Key Business Rules

### Synchronization

The app stays in sync with the remote backend while remaining fully usable offline. If the server data has been reset, the local database is automatically rebuilt from the remote source. A forced refresh can also be triggered on demand (e.g. after a render failure).

### Budget Spending Calculation

Spent = expenses minus refunds. It is the change of the envelope with the opposite sign, parts included; new money and transfers are not spending. Unassigned transactions appear in a "Другое" (Other) group. Transactions in unsupported currencies are listed in the budget but excluded from amount totals.

### Envelopes

- An expense is paid by the envelope of its budget, its parts by their own. To cover a budget from another envelope, add a move.
- Every record is converted at the rates of its own month.

See [Envelopes PRD](../components/Envelopes/PRD.md) for plans and transfers.

### Months and Time Zones

`cfg:time_zones` lists where the family lived. A month starts at 00:00 of the 1st in that zone and lasts until the next month starts, so every record is in exactly one month on every phone. Without the setting the phone's zone is used. The transaction list and forms show the phone's time.

### Transaction Form

See [TransactionForm PRD](../components/TransactionForm/PRD.md) for form-to-schema mapping rules.

### Transaction Filtering

Text search supports mistyped input via cross-layout (English/Russian keyboard) matching. Account filter matches against both `account_from` and `account_to`; bucket filter matches against both `bucket_from` and `bucket_to`, of the transaction and of its parts.
