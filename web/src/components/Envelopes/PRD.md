# Feature: Envelopes

## Overview

The one place for planning: how much an envelope should have this month, how much to transfer, how much is spent and how much is left. `/budgets` redirects here.

## Rules

- **Plan** has one of two modes, chosen per envelope and month; a new plan takes the mode of the envelope's previous one:
  - «Всего на месяц»: how much must be in the envelope for the month, leftover included. The month starts from a clean slate.
  - «Добавить к остатку»: a sum on top of whatever is left, overspend included. A piggy bank; a negative sum returns money to the wallet.
- **Allocated** (the plan of the month): the whole plan of clean-slate envelopes plus only the added sums of piggy banks. Everything else (the bar, «потрачено … из …») counts the leftover too.
- **To transfer** = plan − balance at the month start − already transferred by plan this month. For «Добавить к остатку» the balance at the month start is left out. Negative: the excess goes back to the wallet. Ordinary moves and spending don't change it.
- **Available** = month start + income + transfers and moves − spending. Only records move money; a plan by itself changes nothing. The card shows it in the plan's currency.
- **New money** lowers no spending. It is put into a piggy bank and adds to what it keeps, or into the wallet. To spend it this month, raise the plan and transfer. Refunds lower the spending of their budget.
- **Wallet** = money on the accounts no envelope is bound to, minus the other envelopes, at the rates of the month on the screen. It always matches the accounts; what the change of rates did is the line «Курсовая разница».
- **Spent**: see [Domain PRD](../../domain/PRD.md). The card shows it in the plan's currency.
- **What the month used up** («Израсходовано за …») = spending of ordinary budgets + sums added to piggy banks, one month only:
  - «Траты в пределах плана»: spending of ordinary budgets within their plans.
  - «Отложено в кубышки»: the sums added to piggy banks by the plan of the month. They count from the start of the month, whether spent or not. What is bought with them, in this month or later, doesn't count again and is shown on its own line together with purchases from new money and moves.
  - «Сверх плана»: overspending of each budget on its own, so what one budget saves never hides it. Includes an overspent piggy bank and spending of a budget with no plan.
  - Envelopes bound to accounts are left out: they are money, not a month's spending.
- **Plan changes**: free before the month starts. From the 1st every edit is an adjustment with a required reason, in the same currency and mode; the original amount stays visible. Past months are read-only.
- **Moves belong to a month, not to a moment**: a move acts from the start of the month open on the screen and has no date. Adjustments have no date either, only their order.
- **No plan**: the wallet (it fills the others) and envelopes bound to accounts (they equal their accounts).
- **Every month works the same.** Transfers by plan for March 2023 – December 2026 were restored in the data, so an old month ends with plan − spending.

## Screen

- Month picker: months with plans, the current and the next one; opens on the current month.
- «Израсходовано за …» on top: its three parts, who overspent, and below a line what was bought from piggy banks and what they still keep. The bar is the plan of the month: the three parts and what is still free. «По плану свободно» = plan − all three, so overspending of one budget eats what others saved. The mark «сегодня» is how much of the month has passed. Opens the list of operations of the common budgets («ОБЩИЙ»).
- «Распределено на …» instead of it, while the month has no rates.
- Envelopes to transfer: the button «Перевести»/«Вернуть» on the card itself, and at the top their number, what the wallet will keep and «Перевести всё». The next month shows the same as a forecast without buttons; past months have none.
- Cards: wallet, then the groups «Сверх плана», «В пределах плана», «Кубышки» and «Без плана» (common envelopes first in each), then «Другое» when it has spending. The bar shows spending against the plan: blue for a budget, purple for a piggy bank, orange after a gap for overspending; empty when refunds exceed spending; none when both the plan and the spending are zero. The same mark «сегодня» is on budgets within their plan, never on piggy banks. The amount on the right is labelled «осталось», or «не хватает» when it is negative; the wallet and envelopes bound to accounts have no label. A piggy bank shows its month as a sum: «было», «пришло» (by plan, new money and moves; «ушло» when more was taken out), «потрачено». The others show «потрачено … из …» and a line with ordinary moves, if any; the wallet also the total moved to envelopes by plan, split into the plan of the month and the debts of earlier months closed by the transfer (or minus their leftovers), once nothing is left to transfer. The window has the same words with every source on its own line.
- There is no separate list of moves: they are in the windows, titled by the other side («Из Кошелька»), in the wallet's window in the order of cards.
- A card opens a window with «Операции» (one feed of purchases, income and transfers by day; moves last, under «Начало месяца»), «План» (the mode, original amount, adjustments in order, the items of the [plan list](../PlanList/PRD.md) with their ticks) and «О конверте» (currency or accounts, categories).
- A purchase of this budget paid from another envelope is dimmed: it counts as spent in the budget and leaves the balance alone.
- In a split purchase the parts of other budgets and the total are under a grey layer. «ОБЩИЙ» and «Другое» dim nothing.
- Days are cut by the time zone of the month, not of the phone.
