# ASPN local operation

Open http://localhost:5174/aspn after starting the existing Zenres VM and the host service with `systemctl --user start zenres-aspn`. The local app build uses `ASPN_LOCAL=1` to allow the loopback bridge. Keep the VM isolated. The build in the running VM has been updated directly. Recreating the VM from the original payload will require reinstalling the updated app build.

The host service reads ~/.config/zenres/aspn.env (owner-only SERPAPI_KEY). The recognition process requires ~/Vertex/runtime and the Gemma E2B and mmproj files under ~/Vertex/.models. It runs on the CPU on demand via a private Unix socket. No photo goes to SerpApi. Search phrases can contain text inferred from photos, so review before searching sensitive images.

1. Enable **Identify and search on upload** before selecting a product image for automatic Indian shopping search. For review first, leave it unchecked, upload, and click **Identify photo**. Edit the query if needed. International mode uses four searches including India.
2. Confirm at least three comparable offers with matching size, condition, variant and quantity. Only confirmed INR offers enter the median. Enter unit cost, shipping, fee and target margin to check estimated profit. Include other expenses in costs as appropriate.
3. Review generated text and selling price, choose the layout and create a PNG. Schedule only for the local showcase. Browser storage is local to the account and origin. Signing out into the demo workspace shares the demo dataset in this browser.
4. Import a campaign-specific CSV with header `order_id,status,amount_inr`. Use simple unquoted order IDs, one paid unit per line, for example `ABC-42,paid,600.00`. No refund reconciliation. Preview views count towards local metrics. Clearing browser data erases campaigns.

No external ad placement or payment collection is configured.

## VM account ledger and payment tests

Signed-in users can save a campaign snapshot to the VM ledger, scoped to the authenticated user. The browser draft and account ledger have separate lifetimes. The ledger keeps only title, layout, price, time, campaign references and reconciliation data. It does not store photos or customer contact details. Snapshots are immutable per browser campaign ID.

The VM uses Node 26 with built-in SQLite. The local zenres-app service uses StateDirectory=zenres-aspn and ASPN_DB=/var/lib/zenres-aspn/ledger.sqlite. The VM-only environment file /etc/zenres-aspn-test.env contains a synthetic signing secret. Keep this endpoint private. After a full rebuild, the local VM helper aspn-db.sh can recreate the configuration before service restart.

POST /api/aspn/events verifies the raw request against X-Razorpay-Signature. Test payment.captured events need an INR payment for exactly one listed unit, a unique order_id and notes.aspn_campaign matching the saved reference. Refunds use refund.processed and payment_id. Replayed IDs are ignored. No checkout creates these notes yet. Missing references or price mismatches do not book a purchase. Unmatched refunds are retained to allow out-of-order delivery. Before production, bind issued orders to campaigns on the server, reconcile unmatched events and enforce retention and backup policies. Never mix provider test data with live data.

The historical median requires at least three unrefunded captures with the same normalized title. Any partial refund excludes the unit from this benchmark. It does not estimate demand, causality or profit. The Facebook, Instagram and Google Ads JSON exports are internal briefs, not provider API payloads. No destination, audience or budget is configured.

Run the VM-only aspn-ledger.py check from the ZENRES root to create a fresh synthetic account and exercise authentication, signature rejection, replay and partial refunds. The automated check uses the isolated inbox and does not call Razorpay.

## Price experiments and database staging

After entering cost or shipping, open Campaign budget & price test. Compare expected units at the current and alternate prices over the same period. The model subtracts entered costs, shipping, fees and the full ad budget. The spend limit reserves the target margin. Sales volume is a seller assumption. The local vision model can suggest up to three headlines. Check each against the physical product.

The account ledger continues using SQLite. Catalogue and stock transactions use PostgreSQL via migration 010. The PostgreSQL migration 009_aspn.sql is staged for a future data adapter. Run bash scripts/test-aspn-db.sh from the worktree to test using an ephemeral Unix-socket-only PostgreSQL instance. Use a non-owner, non-BYPASSRLS role and set app.current_org_id and app.current_user_id transaction-locally using verified server identity. Resolve any unmatched provider events before inserting into aspn_events. No live migration, backfill or production credentials are included.

## Offline seller walkthrough

1. Leave automatic search off. Choose a product photo and use **Identify photo**. Review the local AI drafts. Use saved marketplace pages or manually add independent comparable photos and prices. Tick three matches to get an INR range.
2. Enter the selling price. Give the product a stable catalogue name independent of the ad headline. Enter physical stock, the alert threshold, landed cost (including shipping), fee and desired margin. **Save product** stores a compressed photo and snapshots the confirmed range. **Update product** adds another snapshot when comparisons are selected. The chart shows the most recent eight of up to 180 snapshots.
3. Open a saved product to restore its pricing inputs. Import previous daily units with a date,units CSV for up to 28 days before creation. Omitted dates count as zero from the first observation. After seven observed calendar days and three sold units, the seven-day estimate blends the recent daily sales rate with the observed baseline. It measures fulfilled sales and cannot estimate unmet demand during stockouts.
4. The suggested test price uses the most recent saved median (otherwise the saved price), with a 5% test adjustment for low or excess supply when there is sales evidence and a benchmark. The target-margin floor takes precedence. Prices never change automatically.
5. Generate a PNG, save any price changes, and schedule locally. A linked campaign checks current stock and the saved product price at sale time. An unlinked campaign does not affect inventory. One unique reference equals one unit. If the browser fails after a database debit, retry on the same campaign using the same order IDs to recover without another debit. Deleting a product erases its stock history. Old ads will no longer record linked sales.
6. Enter costs and spend, compare campaigns, run budget scenarios and export CSV. The budget cap applies even to a single campaign. Returns, taxes and missing costs require separate accounting. The simulation never spends funds.

## Developer checks and recovery

From the parent ZENRES directory run `bash .local-vm/aspn-offline-check.sh` with the VM and local recognition service running. This runs browser checks, synthetic database orders and a synthetic account with signed test events. It does not use the live shopping tests. Use `bash .local-vm/aspn-update.sh` for a fresh local app build. The VM uses Arch PostgreSQL 18, private socket /run/aspnpg, peer authentication, role zenres and forced row policies. For a fresh compatible VM install with `bash .local-vm/aspn-install-pg.sh` before updating the app. Never replace an existing cluster with incompatible major-version binaries.

Run `./.local-vm/ssh.sh 'sudo bash -s' < .local-vm/aspn-backup.sh` while writes are idle. It creates a root-only PostgreSQL dump and SQLite snapshot under /var/backups/aspn inside the guest, validates a throwaway restore and checks accounting totals. These are local copies on the same VM disk. Browser IndexedDB campaigns, guest cookies and browser photos are outside these backups. Preserve the guest cookie to revisit guest products. Use a signed-in account for cross-browser catalogue access. This setup is for local testing only.
