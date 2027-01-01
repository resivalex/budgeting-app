# Feature: Plan List

## Overview

What to buy and pay for in a month, line by line. The sums of the list become the month's plan in [Envelopes](../Envelopes/PRD.md).

## Rules

- **An item** belongs to one month and one budget: name, for whom, amount, who suggested the amount, comment, «каждый месяц», «куплено». Each item is its own record, so two people can edit the list at the same time.
- **Names are data**: authors and people come from the setting `cfg:plan_list`, budgets from `cfg:buckets`. Without the setting there is no choice of an author or a person; everything else works.
- **Author of the amount**: shown and changed only in the item's form, so it can't be switched by accident. A new item takes the first one in alphabetical order. Changing the amount doesn't change the author.
- **A new month**: every item not bought in earlier months waits for a decision. An item «каждый месяц» is no different, except that it waits when it is bought too:
  - «Куплено»: the tick was forgotten;
  - «Оставить»: goes to the new month; «Оставить все» does it for all of them, after a question;
  - «Отложить»: goes to «Отложенное», a wish with no month and no money;
  - «Убрать»: doesn't go to the new month.
- **Settled items**: what was bought or dropped in the month before stays in the list of the next month until that month ends, and can be taken back. «Вернуть» removes the tick or the decision, and the item waits again. The tick is the same one: it goes from the earlier month too. Not shown: a bought item that had already been kept or put off, its copy lives on its own; items of months before the previous one.
- An item keeps its key in every month, so two phones starting the same month make no duplicates.
- **The list is not the plan until it is written.** When they differ, the budget shows both sums. Before the month starts, a budget with no plan yet shows only its list.
  - A clean-slate budget: the plan is the sum of its items, bought ones too, rounded. No items: 0, if there was a plan this month or the month before.
  - A piggy bank: the added sum is typed by hand, by default the previous one. The sum of what is left to buy is shown next to what is in it.
- **Writing**: before the month starts, all budgets at once. After that, one budget at a time, as an adjustment with a reason.
- **Rates**: of the month, else the latest known. An item in a currency with no rate leaves its budget unwritten.
- **Past months**: only the tick «куплено» can be changed. The form opens to read.
- An item is not linked to transactions: buying something doesn't tick it.

## Screen

- Month picker: the next month, the current one, older ones that have items, and «Отложенное». Opens on the current month.
- On top: the sum of the list, the plan and «Записать в план»; how many items wait for a decision; then «Оставить все» and the budgets.
- Inside a budget the items are grouped by the person they are for, in the order of `people` in `cfg:plan_list`: the same name for two people is not confused. When there are several people, each has the sum of their items in the currency of the budget. The same on the plan tab of an envelope; «Отложенное» is grouped too, without sums.
- **A month being planned looks like a finished one**: items waiting for a decision stand in their budgets under their people. They are pale and are not counted in the sums until they are in the month. The form of such an item saves it to this month.
- **Settled items** stand in their budgets after the other items of their person, one short line each: struck through, with a check mark if bought or a cross if dropped, and a button «Вернуть». They are not counted in the sums or among those waiting, and have no form. A budget with nothing else is shown too.
- **An amount belongs to its month**: prices and tariffs change, so an item brings its last amount only as a start. Changing it leaves earlier months as they were, and the next month starts from the new one.
- A tap on an item opens its form; another month chosen there moves the item.
