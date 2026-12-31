# Feature: Transaction Form

## Overview

Step-by-step transaction creation and editing interface with intelligent defaults, validation, and bucket assignment.

## Step-by-Step Workflow

The form guides users through fields one at a time. See [FormInputs PRD](./FormInputs/PRD.md) for individual field behavior and mobile experience.

## Transaction Type Rules

Supports income, expense, and transfer types. For transaction type derivation rules, see [Domain PRD](../../domain/PRD.md).

- **Transfer**: Origin and destination accounts are independent and may be equal.
- **Envelope of a transfer**: optional «из конверта» and «в конверт», hidden behind a link while it is the wallet.
- **Envelope of an expense**: its budget pays, each part is paid by its own.
- **Accounts bound to an envelope**: their side always names that envelope; other accounts and parts are not offered it.
- **Parts**: each has an amount, and together they are less than the total: the main budget always has a share of its own. Otherwise what is left is shown in red and the record can't be saved.
- **Kind of an income** («Что это?»): «Возврат покупки» or «Новые деньги», nothing is chosen in a new record and it can't be saved without it. Changing the kind clears the buckets of the record and of its parts.
  - A refund needs a budget; the wallet is not offered.
  - New money goes to the wallet or to a piggy bank of the record's month («Куда положить»), its parts too. Under the wallet a hint tells to raise the plan to spend the money this month.
- **Month note**: «Учитывается в …» appears under the date when the budget month differs from the phone's.

## Field Visibility by Type

- **Income/Expense**: Account, kind (income), BudgetName, Category, Payee, Comment, Parts
- **Transfer**: Account (source), source bucket, Account (destination), destination bucket, Comment

## Smart Initialization & Defaults

- Edit mode: pre-fills all fields from the existing transaction; navigating to an invalid transaction ID redirects to home
- Bucket auto-assigned from selected category
- Budget-first flow: after account selection, user picks budget before category
- Budget-aware category ordering: categories belonging to the selected budget appear first
- Bucket dropdown: matching buckets first, then non-matching, default bucket always last
- Payee/comment suggestions filtered by context from transaction history

## Value Preservation on Type Switch

Switching transaction type preserves the primary account and active bucket while resetting hidden fields:

- Primary account maps to `accountTo` for income, `accountFrom` for expense/transfer — if the new primary field is empty, the value moves from the old primary
- The budget stays on the side of the own account on income↔expense switches; a switch to or from a transfer clears it
