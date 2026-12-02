# Feature: Budgets

## Overview

Budget management system providing visual tracking of spending limits across categories with multi-currency support and progress visualization.

## Business Rules

### Spending Calculation

Spending is computed from bucket postings — see [Domain PRD](../../domain/PRD.md) for canonical rules. Default-to-default transfers are excluded from budget spending. A transaction can contribute to every named bucket it touches; transactions that touch no named bucket appear in the uncategorized pool.

### Budget Categories

- **Named budgets**: User-defined with editable amounts and currencies
- **"Другое" (Rest)**: Auto-generated, collects all transactions not assigned to any named budget
- **"ОБЩИЙ" (Total)**: Auto-generated summary of spending across all named budgets; read-only

### Budget Breakdown

Each month limit carries a `breakdown` string — free text justifying its amount; may be empty. "ОБЩИЙ" and "Другое" have none.

### Budget Info Modal

Opened by long press on a budget. It shows the total, editable with the pencil, and four icon tabs of one style, with exactly one open: transactions (receipt; the default), spent and remaining (wallet), categories (tags; hidden when there are none) and the plan breakdown (clipboard; hidden when empty).

### Progress Visualization

- Multi-segment progress bar: spent / remaining / overdraft / profit — normalized to never exceed 100%
- Common expectation ratio: visual marker showing expected spending progress based on current date within the month

### Multi-Currency Support

Per-month currency configurations define a main currency and conversion rates. All budget totals are converted to the month's main currency for comparison.

### Currency Weights

Below all budget lines, relative currency weights are displayed (8 decimal places). USD is the base currency (weight 1.00000000). If USD is not present in the month's config, the most expensive currency (highest value per unit) is used as the base instead.
