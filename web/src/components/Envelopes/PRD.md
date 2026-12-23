# Feature: Envelopes

## Overview

The one place for planning: how much an envelope should have this month, how much to transfer, how much is spent and how much is left. `/budgets` redirects here.

## Rules

- **Plan**: how much must be in the envelope for the month, leftover included. One rule for every envelope.
- **To transfer** = plan − balance at the month start − already transferred by plan this month. Negative: the excess goes back to the wallet. Ordinary moves and spending don't change it.
- **Available** = month start + income + transfers and moves − spending. Only records move money; a plan by itself changes nothing. The card shows it in the plan's currency.
- **Wallet** = money on the accounts no envelope is bound to, minus the other envelopes, at the rates of the month on the screen. It always matches the accounts; what the change of rates did is the line «Курсовая разница».
- **Spent**: see [Domain PRD](../../domain/PRD.md). The card shows it in the plan's currency.
- **Plan changes**: free before the month starts. From the 1st every edit is an adjustment with a required reason, in the same currency; the original amount stays visible. Past months are read-only.
- **Moves belong to a month, not to a moment**: a move acts from the start of the month open on the screen and has no date. Adjustments have no date either, only their order.
- **No plan**: the wallet (it fills the others) and envelopes bound to accounts (they equal their accounts).
- **Every month works the same.** Transfers by plan for March 2023 – December 2026 were restored in the data, so an old month ends with plan − spending.

## Screen

- Month picker: months with plans, the current and the next one; opens on the current month.
- Envelopes to transfer: the button «Перевести»/«Вернуть» on the card itself, and at the top their number, what the wallet will keep and «Перевести всё». The next month shows the same as a forecast without buttons; past months have none.
- Cards: wallet, «ОБЩИЙ», common envelopes, the others, «Другое» when it has spending. The bar shows spending against the plan with a mark of how much of the month has passed. When money was moved this month, a line shows the leftover of the previous month and the transferred amount; for the wallet, the total moved to envelopes.
- There is no separate list of moves: they are in the windows, titled by the other side («Из Кошелька»), in the wallet's window in the order of cards.
- A card opens a window with «Операции» (one feed of purchases, income and transfers by day; moves last, under «Начало месяца»), «План» (original amount, adjustments in order, breakdown) and «О конверте» (currency or accounts, categories).
- A purchase of this budget paid from another envelope is dimmed: it counts as spent in the budget and leaves the balance alone.
- Days are cut by the time zone of the month, not of the phone.
