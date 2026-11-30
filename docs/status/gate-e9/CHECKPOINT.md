# Gate E.9 Procurement — checkpoint

Agent 2 of Wave 3 (owner directive 19 Nov 2026). Worktree `D:\laragon2\www\propertyos-e9`, branch
`feature/gate-e9-procurement-claude` from `b9fdffa`. Ports 8973–8975 (`E2E_PORT_OFFSET=3800`). Test output in
`test-results-e9/` (git-ignored).

## Milestones

| # | State | What |
|---|---|---|
| 1 | committed locally `4a779bf` (targeted tests only) | Contracts, permissions, roles and personas, mock API (43 endpoints), seed, golden vectors, API tests, E.13 registry, E.8 server connections |
| 2 | committed locally `c1da612` (typecheck + lint) | UI: the 8 screens, E.8 UI connections, i18n, register 139/108/115, e2e/smoke/evidence specs written |
| 3 | committed locally `3fce25b`, `cef045b`, `7e4f3d0` | test-only principals (E.3's build swap) for BVA commitments and a both-hats holder; principal scan ignores sourcemap `mappings` (VLQ false positives); targeted e2e + smoke 29/29 and evidence 6/6 under the lock; six defects fixed (E9-D1…D6); Vitest mutants 31/35 single (the 4 left are redundant guards, pairs caught) |
| 4 | done (28–29 Nov) | browser mutants **4/4**; pre-final at `2137ab8`: typecheck 0, lint 0, Vitest 2,226/2,227 (known finance timeout; passes alone), normal build 0 principal hits, test build holds them; E9-D7 (`4944bde`) and E9-D8 (`2137ab8`) fixed; complete Chromium **908/908** (21:10–22:32Z, AC), C.2 videos 2/2, FF+WK smoke **114/114**, identity:327 10/10, s2a:52 WebKit 15/20 (known); axe 2,062 scans 0 violations; 87 PNGs reviewed; report and test results written; pushed for GPT/owner review (STOPPED) |

## Milestone 1 (targeted checks)

- Typecheck: clean (before the API test file).
- Vitest: `procurement.test.ts` 12/12 (vectors), `procurement.api.test.ts` 37/37; developer + roles + contracts suites 541/541 after extending the pinned handler registry.

## How to resume

1. `git status`; read this file and `git log --oneline b9fdffa..`.
2. Node: `export PATH=/d/laragon2/bin/nodejs/node-v20.20.1-win-x64:$PATH`.
3. Continue with the next milestone in the table.

## Owner decisions (provisional, fail-closed)

- **E-06** new fictional Larkspur people, each with a role of its own: Areeba Farooq (`lsp_procurement_officer`,
  `usr_lsp_0040`, all projects), Danish Rafiq (`lsp_procurement_approver`, `usr_lsp_0041`, all), Yasir Nawaz
  (`lsp_storekeeper`, `usr_lsp_0042`, Larkspur Heights only), Sobia Hanif (`lsp_invoice_matcher`, `usr_lsp_0043`,
  all). No existing role or person gains anything; D-INT-07 is not extended; none holds an E.8 permission.
- **E-07** permissions (module `procurement`): `procurement.manage`, `purchase_request.approve`,
  `purchase_order.approve`, `goods_receipt.record`, `procurement.match`, `match_exception.approve`.
- **E-31** zero tolerance; a bill matched with a difference is held in E.8 until a second person approves the
  exception; the lowest quote is never selected automatically; a selection needs a written reason.
- **E-27** no thresholds; every request, order and amendment needs a second person.
- **E-17 / E-18** no journal, posting, payment or settlement; an order is "Committed — not an expense".
- Commitments in budget vs actual only for readers who may also see the cost centre's orders (`procurement.view`).
