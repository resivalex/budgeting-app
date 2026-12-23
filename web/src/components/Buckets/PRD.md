# Feature: Buckets (Назначения)

## Overview

Displays all configured buckets with their current balances calculated from transactions, broken down by account, with currency conversion to a selected main currency.

## Calculation Rules

Balance per bucket per account is calculated from bucket postings — consistent with [Domain PRD](../../domain/PRD.md) spending rules. The page shows only where the money is: postings on the outside account are skipped, so spending, income and reallocations are not listed. Account-bound buckets follow the same binding as envelopes (see [Domain PRD](../../domain/PRD.md)). Zero-balance accounts and buckets without money are excluded from display. Exchange rates are built by iterating month configs from oldest to newest, keeping the most recent rate for each currency. Total balance per bucket is converted to the user-selected main currency.
