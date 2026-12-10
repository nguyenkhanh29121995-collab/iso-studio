# V106 — PostgreSQL: "column initial_value of relation variables does not exist"

## Cause
V103 added the Initial / Current value columns and put `ALTER TABLE variables ADD COLUMN initial_value TEXT`
in the **legacy baseline list** (`SCHEMA`, migration 1). A database that has already recorded migration 1 never
runs that list again, so existing databases (PostgreSQL most visibly) never got the column. Saving variables
from a script (`pm.collectionVariables.set` / `pm.globals.set`, via `/api/variables/patch`) then failed.

## Fix
- `app/services/migration.py`: new versioned **migration 8 `variables_initial_value`**. It runs once on every
  existing database, SQLite and PostgreSQL. If the column already exists, the duplicate-column error is ignored.
- The ALTER was removed from the baseline list. A new database gets the column from migration 8 too.
- `patch_variables` and `POST /api/variables`: if the column is still missing, the INSERT is retried without
  `initial_value`. One missing column no longer blocks saving variables.

## After updating
Restart the server. The log shows migration 8 applied, and the error is gone. No manual SQL is needed.

Test: `tests/check_variables_initial_value_migration.py`.
