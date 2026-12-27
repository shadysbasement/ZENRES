# ASPN local product analysis

Use the exact loopback origins below. Each stage runs a separate Node process with a private build directory and SQLite files under the ignored .aspn-local folder. All run on the same host and share installed packages and the local search service. No Vercel deployment is involved.

| Stage | URL | Launch from apps/web-app |
|---|---|---|
| DEV | http://127.0.0.1:5181/aspn | bash scripts/aspn-serve.sh dev |
| TEST | http://127.0.0.1:5182/aspn | bash scripts/aspn-serve.sh test |
| STAGING | http://127.0.0.1:5174/aspn | bash scripts/aspn-serve.sh staging |

Start the isolated Paperclip service from the repository root with `bash scripts/aspn-paperclip/start.sh`. Wait for the planner to be ready. In a second terminal launch the local bridge with `node scripts/aspn-local.mjs`. Uploading starts Google Shopping research via SerpApi. Only allowlisted product words and selected public model identifiers are sent as search terms. Unsupported terms can reduce coverage. No external LLM is enabled. Files, photos, margins and costs stay local. A product may use up to two free searches per market. Cached searches do not consume quota.

1. Import aspn-example.csv for two fictional products or download a blank CSV template. Use a quoted image data URI for CSV photos or embed the photo in your PDF. For PDF files use labelled fields Product, Manufacturing Price and Profit Margin. Only the first ten pages and ten images are processed. English OCR runs when the text layer contains fewer than 20 characters. Review suggested image assignments, especially scanned pages and logos. Mixed scanned and selectable text may require a CSV.
2. Wait for “Compared file created”. The comparison PDF includes matched prices, sources and available URLs. ASPN matches title terms and model numbers, filters common accessories and chooses one median-ranked offer per seller. Fewer than three sources are marked as limited. A failed search or no matching prices produces a cost-only estimate. Check the evidence before relying on a particular variant.
3. Select an objective for this batch. Competing targets the median subject to the viable floor. Increasing sales can test a 5% cut if already at or below the median. There is no volume guarantee.
4. Confirm the maximum manufacturing cost needed for the original margin. The editable cost starts at the lower of the original cost and the suggested limit. Adjust your own cost, price or margin. Changing the margin recalculates your selling price after fees.
5. Choose Create final report, then download the generated PDF. Save revision stores a separate snapshot of inputs, selected images, offers and final figures. Reopening regenerates recommendations using the installed engine. Download the original PDF for an exact record.

The previews default to a browser-specific local workspace. Access depends on an HTTP-only cookie that expires after 30 days. Clearing it loses access. The local database retains saved data beyond cookie expiry. Use sample data. An authenticated workspace requires a matching local identity service. The launcher reserves a separate local auth endpoint per stage, 1000 above the app port. No production credentials are used.

## Verification

Run `CHROMIUM_PATH=/usr/bin/chromium bash scripts/aspn-check.sh`. Set ATHENA_BIN to override the installation path. Keep port 4184 available. Install Poppler, Tesseract with English language data, and ImageMagick. The temporary Git index includes ASPN changes without touching the user's index. The script checks types, tests and the Node build and runs the same browser scenarios against independent release copies and scratch databases before updating stage symlinks. Restart previews after promotion. Run `node scripts/aspn-account-check.cjs` on port 4198 for an isolated account contract test using a simulated identity endpoint.

A missing ORIGIN caused legitimate saves to return 403 in the gate runner. The runner now sets an explicit local origin and tests legitimate saves, reload, cross-origin denial, malformed PDFs, image-only PDF extraction, desktop/mobile layout and PDF output. Browser shopping results use fixed data to avoid consuming search quota.

## USD and INR

Use $ or USD for dollars, ₹ or INR for rupees, or a currency column with USD or INR. Without any indication the product defaults to INR. Cost and selling price must share one currency per product. Multiple products in a batch can have different currencies.

The target market initially matches the product currency. Optionally select India or United States to re-run comparison automatically for that product. Original offer amounts stay in the target market currency. The analysis converts them to the product currency before calculating the benchmark.

Only the currency pair is sent to Frankfurter. ASPN fetches the latest available dated reference rate and caches it locally for up to one hour. Each saved revision keeps the rate used and its retrieval timestamp. Without a rate you can still compare prices in the original currency. Additional converted amounts are rounded to two decimal places.

To exercise the styled Office Table regression, set ASPN_TEST_PDF to the file path when running scripts/aspn-check.sh. The test uses simulated US and Indian results and makes no marketplace request.

## Paperclip isolation and zero-spend policy

Only ASPN marketplace query planning uses Paperclip. The private Paperclip company has one process agent with no external model, no inherited credentials and no access to the rest of the checkout. A Bubblewrap network namespace restricts it to its own loopback. PostgreSQL runs inside that namespace. The only host-facing interface is a restricted local Unix socket, not a management UI. The ASPN bridge alone holds the SerpApi credential. Its bounded in-memory cache is scoped by origin, market and sanitized query.

Local prerequisites include Bubblewrap with user namespaces, PostgreSQL tools, curl and Node 24.11 or newer. For a fresh checkout, from apps/web-app run:

```sh
mkdir -p .aspn-local/paperclip
(cd .aspn-local/paperclip && npm install --prefix "$PWD" --ignore-scripts --no-audit --no-fund --save-exact paperclipai@2026.1221.0)
```

Check service health from apps/web-app with `curl --unix-socket "$PWD/.aspn-local/paperclip/run/planner.sock" http://localhost/health`. Local state and logs are under the same ignored paperclip directory. Restart both processes after changes to the policy modules.

An uncached query needs an exact policy-approved response from the Paperclip process agent. Free SerpApi plan and remaining quota are checked again before shopping. Unavailable or exhausted quota, unknown terms or a missing planner produce a limited-data result. The free Frankfurter lookup uses USD and INR only. No automatic purchase, paid fallback or subscription login is configured. External service pricing and account settings are outside this local application. Keep the shopping account on its free plan without paid upgrades.

Use synthetic inputs when testing. Verify with `node --test ../../scripts/aspn-paperclip/policy.test.mjs ../../scripts/aspn-shopping.test.mjs`.

## ASPN listing verification and disconnected operation

The local bridge runs Qwen 3.5 9B via a private llama.cpp socket and retries with 4B on errors. A valid rejection stays rejected. Keep Vertex's two weights in ~/.local/share/vertex/models and the runtime in ~/.local/share/vertex/app/runtime/bin. The bridge releases the model after 45 idle seconds. It sends no client file to a model. The browser still checks the original model, seller and currency.

### Optional hosting

Use a separate Workers Free account with no paid upgrades or prepaid credits. Verify the account plan independently before enabling it. Use a dedicated free SerpApi account. Gemini is optional and must have a dedicated project with no billing account linked. The flags below record administrator confirmation and cannot detect later billing changes. Remove the corresponding flag before changing plans. Do not enable Gemini where free-tier data use is unacceptable. Antigravity has no independent quota in this integration.

1. In scripts/aspn-verify create the D1 database aspn-verification using Wrangler, replace the ID placeholder in wrangler.toml and apply schema.sql with wrangler d1 execute aspn-verification --remote --file=schema.sql.
2. Configure Worker secrets ASPN_TOKEN (random, at least 32 characters), SERPAPI_KEY and WORKERS_FREE (confirmed). Optionally add GEMINI_API_KEY and GEMINI_UNBILLED (confirmed). Keep all secrets out of Git. Deploy the Worker with Wrangler after confirming the free plans.
3. Set ASPN_WORKER_URL to the exact HTTPS workers.dev origin without a trailing slash and ASPN_WORKER_TOKEN to the matching ASPN_TOKEN in the private local bridge environment if remote backup is desired. Restart the bridge. Missing configuration keeps matching local.
4. In a Vercel preview set those same two private variables plus ASPN_HOSTED=1 and AUTH_API_URL for a functioning hosted sign-in service. Leave ASPN_LOCAL unset. Verify unsigned requests return 401 and test a signed-in synthetic CSV before promoting. PDF extraction and revision storage remain local-only.

The local bridge reserves a sanitized query before searching, cancels on success and requests immediate cloud processing on failure. Abandoned reservations become eligible after three minutes. The Worker runs a sweep every five minutes. It uses Workers AI first, then optional Gemini. Failed jobs retry with increasing delays for up to 24 hours. Results are shared by sanitized market and query for up to 24 hours. Only public shopping offers and recognized query terms are stored. After a shutdown, resubmit the same input to retrieve completed checks. Unsubmitted rows, reports and local photos are not recovered by the worker. Hosted requests go directly to the cloud because a hosted server cannot assume access to the laptop.

## Shared Zenres workspace

Use app.zenres.in/aspn with the www.zenres.in login return route. The public site and workspace must both use the same Zenres identity service. Verify the secure Zenres session cookie covers the app subdomain. Vercel deployment login alone does not establish an application session.

Keep ASPN_DEDICATED and ASPN_LOCAL unset on the shared workspace. Configure ASPN_ALLOWED_EMAILS for existing workspace users and ASPN_CLIENT_EMAILS for approved ASPN-only accounts. Both lists are private and comma-separated. Keep ASPN_INTERNAL_IDS empty unless a specific account ID is explicitly authorized to manage other accounts' histories. Use AUTH_API_URL and SERPAPI_KEY for direct research. Enable VITE_ASPN_HISTORY=1 at build time only after configuring a private ASPN_DATABASE_URL. PDF history has a combined 4.4 MB limit. CSV reports are download-only.

After a Node build, run ASPN_TEST_PDF=~/Downloads/styled_wooden_table.pdf node scripts/aspn-private-check.cjs from apps/web-app. This uses a temporary identity service, mock research and an unavailable exchange rate. Verify real sign-in, offers, history and access isolation separately before promotion.

## Pricing rules

Use one currency per row and at most two decimal places for money and percentages. Add optional CSV fields `additional_expenses`, `current_price` and `fee_pct`, or PDF labels **Additional Expenses**, **Current Selling Price** and **Platform Fee**. Enter a per-unit amount for applicable shipping, fixed fees, taxes or returns that are excluded from manufacturing cost. Enter the applicable percentage fee separately. Omitted expenses and fees default to zero. ASPN does not look up marketplace fee schedules.

Open **Pricing rules for this batch** to adjust the minimum margin and sales test discount, both initially 5%. The minimum is capped at each product's target. ASPN rounds fees half-up and tests the exact profit ratio at each candidate price. If no median exists, competing uses the protected target price and increasing sales tests the discount subject to the protected minimum. Missing current prices are estimated at the protected target.

A feasible manufacturing cost ceiling can reduce the starting cost in the editable scenario. Check this assumption before using the final profit. If no manufacturing cost meets the target, the report shows the constraint and retains the original cost. Entering a desired final margin recalculates the price, including when final expenses change. Entering a price directly clears that desired margin and displays the actual margin. Downloaded PDFs retain their original figures. Reopening a saved analysis recalculates recommendations using the current rules.
