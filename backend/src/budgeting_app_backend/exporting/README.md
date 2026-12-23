# Exporting Module

Exports all CouchDB transactions as an in-memory CSV string — no temp files.

## Architecture

Fetches all documents from the `budgeting` database, loads `cfg:account_properties` to build an ID-to-name map, replaces account/bucket IDs with human-readable names, and drops CouchDB system fields (`_id`, `_rev`). Uses the stdlib `csv` module and `StringIO` for CSV generation.
