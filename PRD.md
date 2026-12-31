# Feature: Personal Budgeting Application

## Overview

Offline-first personal finance application with multi-currency support, automated backups, and real-time sync across devices.

## Key Business Rules

- **Transaction Types**: Each transaction is classified as income, expense or transfer by which of its accounts is empty — see [Transaction Domain PRD](./web/src/domain/PRD.md) for derivation rules.
- **Budget Assignment**: Every transaction names the bucket (budget envelope) that pays or gets the money; its parts can belong to other buckets. The category-to-bucket mapping determines the default assignment, with manual override available.
- **Multi-Currency**: All features support multiple currencies with configurable exchange rates.
- **Offline-First**: Full functionality without internet; bidirectional sync on reconnect with automatic conflict resolution.

## Component References

- **[Web Frontend](./web/PRD.md)**: User interface and offline-first experience
- **[Backend API](./backend/PRD.md)**: Data management, authentication, and cloud integration
- **[Database](./db/PRD.md)**: Transaction storage and synchronization
