# Shared design reference snapshot

Authoritative source: [DUT-KTPM/infrastructure](https://github.com/DUT-KTPM/infrastructure), locally [../../../infrastructure](../../../infrastructure/README.md). The root service AGENTS.md and latest user-authorized scope govern implementation. This snapshot is read-only reference material, not an independent contract source or authorization to implement example code/schema.

This directory preserves canonical layout: AGENTS.md, README.md and docs/. All shared design Markdown, reference SQL and five official OpenAPI files are included so a single service checkout is readable independently. Follow the focused reading matrix in the service root AGENTS.md. SQL under docs/db-design is existing design reference, never an application migration.

Source base commit: `bdc67fae92d50cc7c50f3acb8be56df16f2c3fbb`. Includes the **uncommitted** Project Initialization changes from 28/11/2026; do not claim those changes are present in that published commit. [source-manifest.json](source-manifest.json) records SHA-256 of every copied file plus contract versions; compare with the canonical working tree to verify exact provenance.

On 29/11/2026, the three User listing contract files listed under contractUpdates were refreshed from the uncommitted canonical working tree based on infrastructure commit 7eea0c64d67b182a1a3e05478cbd915be4ef0a02. The User API snapshot now records version 1.1.0. The original base commit above still identifies the other snapshot files.

On 01/12/2026, the same three files were refreshed from the uncommitted canonical working tree to track User API 1.2.0 and the personal profile endpoint.

To refresh: update/review canonical infrastructure documents and provider/consumer contracts first, then copy the canonical AGENTS.md, README.md and docs/ preserving relative paths into each affected repository. Rebuild the per-file SHA-256 manifest, record the actual source commit and whether the working tree is dirty, and review all affected copies. Do not edit copied contract files independently. When canonical changes are committed later, refresh the source revision explicitly.
