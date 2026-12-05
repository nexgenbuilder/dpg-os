# Release: apply pending migrations 0035–0064

## Preflight findings (read-only, verified this turn)
- Checkout HEAD = baf4bbad72852dd432a8760d0868751d1819c7e4; journal has 65 entries.
- History checker: 35 applied, exactly 30 pending (0035–0064), none skipped/edited, no objects of them exist yet.
- 0003: the old "database row missing" warning is gone. The checker now reports only `snapshot_missing` for 0003: `drizzle/migrations/meta/0003_snapshot.json` does not exist and was never committed in Git. Local 0003 SQL SHA-256 = 4fa962fe…c47c803, matching production.
- "No unique historical migration tree" is only the repair planner declining to offer a file-restore plan; no repair is needed. The Drizzle migrator runs from journal + SQL and checks the newest applied created_at, not snapshots.

## Steps (build mode, after owner gates)
1. Owner records newest backup time (More → Database → Manage → Backups) and runs Export data; downloads storage files.
2. Re-run history inspect; require identical result (30 pending, HEAD unchanged).
3. Run one tracked migration call with a no-op SQL statement (e.g. `SELECT 1;`) — the tool applies all pending journal entries in order (0035–0064) then the no-op. No other DDL.
4. Verify: 66 rows in drizzle.__drizzle_migrations, new schemas/tables present, types regenerated, build log clean.
5. Stop: no publish, no secret changes, no activation of paid/AI gates until owner verifies preview.

## Technical notes
- The migration tool cannot run "only pending" without appending its own entry; the no-op entry is the minimal tracked path.
- Snapshot gap for 0003 is cosmetic; optional later fix is unrelated to this release.
