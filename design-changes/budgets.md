# Design changes: budgets

Source: Doop canvas "Website Design", page `feature/budgets`, brief `BRIEF · budgets`.
All four frames were approved on 20.12.2026 before implementation.

## Goal

A spending limit for a goal or a season (for example 500 € for Christmas gifts), shown like
Trips, with a reminder after every booking that counts towards it: how much is used, how
much is left, how many days to go.

## Frames

| Branch frame                                | Code                                                                         |
| ------------------------------------------- | ---------------------------------------------------------------------------- |
| NEU · Budgets · Desktop                     | `/dashboard/budgets`, `BudgetsContent`, `BudgetCard`, `NewBudgetCard`        |
| NEU · Budget detail · Desktop               | `/dashboard/budgets/[id]`, `BudgetDetail`, `GiftList`, `BudgetBookings`      |
| NEU · Budget check after a booking · Mobile | `budgetReminders.ts` (toast after saving), `BudgetCheckCard` on the overview |
| NEU · New budget dialog · Desktop           | `BudgetFormDialog`                                                           |

## Components

| Doop          | Code                                                 |
| ------------- | ---------------------------------------------------- |
| BudgetMeter   | `budgets/BudgetMeter.tsx` (bar plus pace marker)     |
| BudgetCard    | `budgets/BudgetCard.tsx`                             |
| AppSidebar v2 | `shell/nav.ts` gets a Budgets entry (PiggyBank icon) |

## Differences from the design

- "Send to" (push to phones) in the dialog is left out: the app has no push channel yet.
  Reminders are an in-app toast after saving a booking and the "Budget check" card on the
  overview for bookings that arrived by bank sync.
- Surprise gifts (open question 1 in the brief, answered "build it now" on 20.12.2026) have no
  frame. Built as a "Keep it a surprise" switch with a reveal day (default 25 Dec) on the add
  form, the edit dialog and the gift list item dialog. Until that day other members see the
  amount with "Surprise" and a gift icon instead of description, merchant and note, cannot
  edit or delete it, and search does not find it.
- No new tokens.

## Follow up (20.12.2026, after first use)

- The item list (was "Gift list", now "Items") is a per budget switch, off by default. Without
  it the detail page shows "Money back" and "Left" instead of the plan figures.
- Money back: incomes added to a budget (friends paying their share) are taken off what was
  spent, shown as "Money back".
- Count only part of a booking: per budget, e.g. 100 of a 185 € dinner. Stored as
  `budgets.amounts` (booking id to amount), set with `PUT /api/budgets/:id/transactions/:txId`.
