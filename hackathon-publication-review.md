# Savoir hackathon publication review

**Decision on 26 November 2026:** The nine files below are proposed for owner review. Publication approval is pending. No existing Savoir source, private workflow, readiness material, encrypted case or credential is included. This review file also stays private.

## Destination and eligibility

The owner named md-abunayem/savoir-brand_visibility_and_aeo_geo_platform and main. Anonymous GitHub HTML returned HTTP 200 with public-repository metadata and the empty-repository setup page. Anonymous Git smart HTTP returned zero refs. The API returned HTTP 403, so the creation timestamp, spending controls, environment protection rules and account settings were not independently observed. The source workspace has no root Git history to certify the creation dates of legacy components.

The event checks history, requires a repo initialized on or after November 12, and excludes old codebases. The private verification engine, Technical Audit, Citation Intelligence, Action Center and its proposal service, Savoir Meter, SQL through 0067, UI, documentation, tests and earlier cloud workflow are excluded. No written organizer exception was supplied. Publishing or submitting any of those requires explicit owner publication approval and written organizer authorization addressing its original provenance. A new destination does not establish eligibility for those files.

Fieldnote is newly authored for this request. It uses its own seed-library copy, fixture, private case format, review tool, workflow and submission material. It imports no Savoir platform modules. Judges retain final eligibility authority. The official deadline is November 26 at 11:59 p.m. IST, November 27 at 12:29 a.m. in Dhaka. Preserve actual commit dates. [Event rules](https://www.kaneclihack.sh/)

## Scope and scans

Gitleaks 8.28.0 inspected the legacy workspace locally with default detection rules, redacted output, a 3 MB per-file cap and dependency, build, cache and Git directory exclusions. It flagged 78 candidate findings across four rule types. They are untriaged pattern matches. Separately, filesystem inventory identified three non-template environment files, two database/backup candidates, five archive/evidence candidates, 4,886 temporary/output/test-result files and 177 documentation/business-material candidates. Categories can overlap. No archive, dump, personal profile, customer dataset, screenshot, API value or historical object was exported. A source pattern scan cannot certify absence of personal or customer information in the legacy workspace.

The original ignore file excludes many sensitive paths and admits templates and most source/documents. Fieldnote uses a default-deny ignore file and an explicit file manifest. The proposed files were read as newly authored synthetic content, checked for unexpected files and symlinks and scanned separately with Gitleaks default rules. **Zero candidate findings.** An isolated untracked Git inventory matched all nine paths and ignored representative environment, token, profile, archive, dump and additional document paths. No file was staged.

## Validation and gates

Local checks passed for Actions linting, Bash/JavaScript/Python syntax, refusal on an unqualified host, Node HTTP responses for the original and approved fixtures, encrypted case round-trip and tampering, rejection of absent approval, valid and invalid synthetic screenshot archives, corrupt PNG scanlines, and linked versus mismatched synthetic case comparisons. These were local implementation checks. Authentication, hosted Chrome sandboxing and network isolation, provider evidence, private delivery and a genuine model decision require real runs.

Use the public candidate README for environment secrets, branch protection, admin billing checks, private storage capabilities, independent stage approvals and case custody. The existing private platform has a separate workflow. Fieldnote records actual reported usage in its own case format and does not issue Savoir Meter receipts. Do not transfer the previous title authorization to this different objective.

## Proposed files

The hash beside each path covers its exact bytes. The scope fingerprint covers the following UTF-8 manifest with LF endings and a final newline.

Scope fingerprint: `739f807cadae6180db2a33867916f957d64e3e886e2416aa271b78360b6411d2`

```text
f1829d9904e976a4f609e0ee9e7a9aa91118975b331f50890262d49d8e107503  .github/workflows/fieldnote.yml
b3c97aad7de8eac35343358cee4770c0f0bbd426e0ef9ccd6b897ddcff3ccf30  .gitignore
e4fca0a109707be33601d1fdc85a741bed8b8664e23c23680b62fa635c1c3728  README.md
84f61eae71acfd3288e4deb63dcde372d3b6b1dc01bf3a79ebc6082c7d06b6e0  case.mjs
9e67d6853d899baa3bbcbb5994a0a74d5bc3fc8527f740e5836798798bbcaf8e  ci/cloud.mjs
7a14131e5ba08f15915d479c1d507dbc57a84f4dd5fd86f92494d6101b2326a0  ci/pack.py
a63ac8ecf173c21e42fedfb36f443e4b0564c6ea009a874cbb94c2388c2ce699  ci/runner.sh
37c2f2a9f6d9d22205e6c6af572cae0b5982f7b1ab701dd6170714b6bc112c24  demo.md
8fc1f9d7ef1c0d8a30cb8be959bdde604b87cb57770ac059e9489816635a0297  fixture.mjs
```

Approval should identify this fingerprint, the public destination, main and the permitted action (commit or commit and push). Any changed file requires a new scope fingerprint. No staging, commit, push, deployment or launch is part of this review.
