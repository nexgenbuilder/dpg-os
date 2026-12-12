# Independent DPG OS repository cutover

December 5, 2026: exact Git refs were transferred and independently verified in the new repository nexgenbuilder/dpg-os. This is the only repository for future independent Agent OS work. The original dpgoutdoorliving is the separately owned client-delivery codebase. No automatic synchronization, backports or merges between products.

## Verified source control checkpoint
- main: b8815ec1d8af1d62c67350cd58529131b8b95829 (existing stable migration baseline)
- agent-os/task-batch-validation: c3825318142fffd87f573fdf77cfe347d04166a3 at import (15 commits ahead, 0 behind, 35 files)
- Both transferred with exact history; original main unchanged.
- Default branch main, repository accessible and writable. Public visibility chosen by owner; do not add credentials, live business data or private operational records to repository or logs. No claim of a completed historical secret audit.

## Release discipline
Maintain a draft PR to main with no merge until acceptance. Candidate SQL in docs is not an applied migration. Existing deployment must continue serving its reviewed baseline. Retargeted workflow to main, pinned Node 22.16.0 and separated standalone tests from dependency installation/integration so failures are independently diagnosable. CI is read-only, isolated, secret-free, does not deploy or call a live gateway. First imported run 47582936025 concluded failure with job 145871330195; steps empty and log download 404. Cause not established. This workflow change is a diagnostic improvement, not proof of a fix.

## Deployment cutover (still pending)
Reconfigure the existing independent Vercel project to the new repository, not the original Lovable project. Preserve existing server-only configuration, database and agent connection records. Do not rotate credentials, replace database, change environment visibility, relax protection or expose unreviewed draft operations. Keep the currently reviewed deployment accessible while checking the new source integration. Preserve the existing canonical agent origin or explicitly coordinate and validate any origin change before retiring the old endpoint. Confirm a stable build at the imported baseline and test current Muse and Dots reads, then run the pending acceptance gates before enabling new operations. No deployment connection changed by this commit.

Next development module: workforce scheduling and confirmation. Use existing workforce transactions and effective workday views; first close the pending estimating release validation rather than accumulate further unvalidated operations.
