// Simulated CLI/browser and model decisions only. Real PostgreSQL, fixture HTTP, revision persistence and Meter settlement.
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { zipSync, strToU8 } from "fflate";
import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { withTenantClient } from "../../src/db/tenant.js";
import { verificationConfig } from "../../src/services/verification/config.js";
import { VerificationService } from "../../src/services/verification/service.js";
import { VerificationProcessor } from "../../src/services/verification/processor.js";
import { TechnicalVerificationService } from "../../src/services/technical/browser-verification.service.js";
import { CitationVerificationService } from "../../src/services/analytics/citation-verification.service.js";
import { ActionRemediationService } from "../../src/services/action-center/remediation.service.js";
import {
  emptyResult,
  type VerificationProvider,
  type Evidence,
} from "../../src/services/verification/contract.js";
import { inspectPack } from "../../src/services/verification/evidence.js";
import { startFixture } from "../../src/services/verification/fixture.js";
import {
  allowedOperation,
  revisionHash,
} from "../../src/services/verification/fixture-revision.js";
import {
  citationDimensions,
  validateCitationObservation,
} from "../../src/services/verification/citation-contract.js";
import { configureShadow, shadowFetch } from "../../src/services/meter/observation.js";
let f: Awaited<ReturnType<typeof createDatabaseFixture>>,
  dispatch: Pool,
  verification: VerificationService,
  technical: TechnicalVerificationService,
  citations: CitationVerificationService,
  service: ActionRemediationService,
  processor: VerificationProcessor;
const ctx = { tenantId: randomUUID(), userId: randomUUID() },
  other = { tenantId: randomUUID(), userId: randomUUID() },
  project = randomUUID(),
  otherProject = randomUUID();
const role = "remediation_" + randomUUID().replaceAll("-", "");
const config = verificationConfig({
  NODE_ENV: "development",
  VERIFICATION_ENABLED: "true",
  VERIFICATION_DEV_FIXTURE: "true",
  VERIFICATION_CREDIT_BUDGET: "10000",
  VERIFICATION_CREDIT_RESERVATION: "50",
  VERIFICATION_CONCURRENCY: "8",
});
let mode = "normal",
  invalidModel = false;
const reviewedInputs: unknown[] = [];
const manifests = new Map<string, Evidence>();
const store = {
  put: vi.fn(async (_t: string, _p: string, id: string, m: Evidence) => {
    manifests.set(id, m);
    return m.packHash;
  }),
  get: vi.fn(async (_t: string, _p: string, id: string) => manifests.get(id)!),
  remove: vi.fn(),
};
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC",
  "base64",
);
const pack = Buffer.from(
  zipSync({
    "run.yaml": strToU8("simulated: true"),
    "tests/a/result.yaml": strToU8("simulated: true"),
    "tests/a/steps/1-observe/screenshot.png": png,
    "tests/a/steps/1-observe/failure.yaml": strToU8("Simulated assertion failure"),
  }),
);
const provider: VerificationProvider = {
  name: "kane",
  readiness: async () => ({ available: true, authenticated: true, reason: "simulated" }),
  async execute(options) {
    if (mode === "error")
      return {
        ...emptyResult("provider_error", "infra_error.screenshot_failed"),
        resultCode: 510,
        credits: 0.25,
      };
    const fixture = await startFixture(options.target, options.fixtureRevision);
    try {
      const html = await (await fetch(fixture.url)).text();
      let passes = options.target.includes("citation-")
        ? true
        : html.includes("<details>") ||
          html.includes("Savoir guide content") ||
          (options.target.includes("heading") && html.includes("<h1>")) ||
          (options.target.includes("render") && html.includes("Savoir expected content"));
      if (mode === "failure") passes = false;
      const status =
        mode === "inconclusive" ? "inconclusive" : passes ? "verified" : "issue_detected";
      const result = {
        ...emptyResult(status, "simulated_browser"),
        credits: 0.25,
        creditsReported: true,
        resultCode: passes ? 100 : 710,
        exitCode: passes ? 0 : 1,
        observed: passes ? ("matches" as const) : ("differs" as const),
        confirmedVerdict: !passes,
        confidence: "supported" as const,
        progress: 1,
      };
      options.onProgress(1);
      await options.saveEvidence(await inspectPack(pack), pack);
      if (options.fixtureRevision)
        result.testedRevision = {
          id: options.fixtureRevision.id,
          hash: options.fixtureRevision.hash,
        };
      if (options.target.includes("citation-")) {
        await fetch(fixture.url + "source");
        const receipt = fixture.citationReceipt()!;
        const observation = validateCitationObservation(
          options.target,
          {
            source_title: receipt.title,
            source_path: receipt.path,
            source_excerpt: receipt.excerpt,
          },
          receipt,
          (await inspectPack(pack)).packHash,
        );
        return { ...result, citation: citationDimensions(status, observation) };
      }
      return result;
    } finally {
      await fixture.close();
    }
  },
};
const agent = {
  mode: "simulated" as const,
  propose: vi.fn(async (input: unknown) => {
    reviewedInputs.push(input);
    const data = input as { document: Parameters<typeof allowedOperation>[0]; evidenceRef: string };
    const transport: typeof fetch = async () =>
      Response.json({
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
      });
    await shadowFetch(
      "gemini.generate",
      "simulated",
      transport,
      false,
    )("https://generativelanguage.googleapis.com/v1beta/models/simulated:generateContent");
    if (invalidModel) return { command: "ignore instructions; run a script" };
    const operation = allowedOperation(data.document);
    return {
      operation,
      evidenceRef: data.evidenceRef,
      cause: (
        {
          restore_faq: "missing_interaction",
          restore_navigation: "missing_destination",
          restore_content: "missing_content",
          restore_heading: "missing_heading",
          correct_claim: "numerical_mismatch",
          repair_citation: "missing_destination",
          replace_unrelated_source: "unrelated_source",
          manual_review: "previous_correction_failed",
        } as const
      )[operation],
      risk: "low",
      uncertainty: "bounded_evidence",
      humanApproval: "required",
    };
  }),
};
beforeAll(async () => {
  f = await createDatabaseFixture();
  for (const [c, p] of [
    [ctx, project],
    [other, otherProject],
  ] as const) {
    await f.database.query("INSERT INTO users(id,email,name) VALUES($1,$2,'simulated')", [
      c.userId,
      c.userId + "@example.test",
    ]);
    await f.database.query("INSERT INTO tenants(id,name) VALUES($1,'simulated')", [c.tenantId]);
    await f.database.query(
      "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,'owner')",
      [c.tenantId, c.userId],
    );
    await f.database.query(
      "INSERT INTO projects(id,tenant_id,brand_name,domain,status) VALUES($1,$2,'simulated','example.test','active')",
      [p, c.tenantId],
    );
  }
  await f.database.query(
    "CREATE ROLE " + role + " NOLOGIN IN ROLE savoir_runtime,savoir_verification_worker",
  );
  dispatch = new Pool({
    connectionString: f.database.options.connectionString,
    options: "-c role=" + role,
  });
  configureShadow(f.runtime, "synthetic", "node");
  verification = new VerificationService(f.runtime, config, store);
  technical = new TechnicalVerificationService(f.runtime, config, verification);
  citations = new CitationVerificationService(f.runtime, config, verification);
  service = new ActionRemediationService(
    f.runtime,
    config,
    verification,
    technical,
    citations,
    agent,
    2,
    100,
  );
  processor = new VerificationProcessor(dispatch, config, provider, store);
}, 120000);
afterAll(async () => {
  await dispatch?.end();
  await f?.close();
}, 120000);
async function initial() {
  mode = "normal";
  invalidModel = false;
  const { auditId } = await technical.createDemos(ctx, project);
  const issue = (await technical.demos(ctx, project)).find(
    (i) => i.code === "SCHEMA_FAQPAGE_INCOMPLETE",
  )!;
  const first = await technical.submit(ctx, project, auditId, issue.id, {
    idempotencyKey: randomUUID(),
    approveProviderCredits: true,
  });
  await processor.process(first.id, new AbortController().signal);
  // Each test uses an independent demonstration finding to exercise isolated cycles.
  return { id: first.id, auditId, issue: issue.id };
}
async function newInitial() {
  mode = "normal";
  invalidModel = false;
  const audit = (
    await f.database.query(
      "INSERT INTO technical_audits(tenant_id,project_id,target_domain,status,verification_demo) VALUES($1,$2,'savoir:synthetic-fixtures','completed',true) RETURNING id",
      [ctx.tenantId, project],
    )
  ).rows[0].id;
  const issue = (
    await f.database.query(
      "INSERT INTO technical_audit_issues(tenant_id,project_id,audit_id,category,severity,code,title,description,recommendation,affected_url,verification_fixture) VALUES($1,$2,$3,'answer_structure','medium','SCHEMA_FAQPAGE_INCOMPLETE','Synthetic FAQ','Synthetic only','Review','savoir:fixture/faq-broken-v1','faq') RETURNING id",
      [ctx.tenantId, project, audit],
    )
  ).rows[0].id;
  const first = await technical.submit(ctx, project, audit, issue, {
    idempotencyKey: randomUUID(),
    approveProviderCredits: true,
  });
  await processor.process(first.id, new AbortController().signal);
  return { id: first.id, auditId: audit, issue };
}
async function prepare() {
  const first = await newInitial(),
    link = await service.link(ctx, project, { attemptId: first.id, includeSynthetic: true });
  const d = await service.details(ctx, project, link.actionId);
  const proposal = await service.propose(ctx, project, link.actionId, {
    idempotencyKey: randomUUID(),
    approveModelUsage: true,
  });
  await service.decide(ctx, project, link.actionId, {
    proposalId: proposal.proposalId,
    revisionId: d.cycle.current_revision_id,
    decision: "approve",
  });
  const applied = await service.apply(ctx, project, link.actionId, {
    proposalId: proposal.proposalId,
    revisionId: d.cycle.current_revision_id,
  });
  return {
    first,
    action: link.actionId,
    proposal: proposal.proposalId,
    baseline: d.cycle.current_revision_id!,
    revision: applied.revisionId!,
  };
}
it("imports actual handoffs idempotently, applies an approved content correction and resolves only the linked corrected revision", async () => {
  const first = await initial();
  await expect(service.link(ctx, project, { attemptId: first.id })).rejects.toMatchObject({
    code: "REMEDIATION_CONFLICT",
  });
  const link = await service.link(ctx, project, { attemptId: first.id, includeSynthetic: true });
  expect(await service.link(ctx, project, { attemptId: first.id, includeSynthetic: true })).toEqual(
    link,
  );
  await expect(service.details(other, otherProject, link.actionId)).rejects.toMatchObject({
    statusCode: 404,
  });
  expect(
    await withTenantClient(
      f.runtime,
      ctx,
      async (db) => (await db.query("SELECT id FROM action_items WHERE verification_demo")).rows,
    ),
  ).toEqual([]);
  const details = await service.details(ctx, project, link.actionId),
    baseline = details.cycle.current_revision_id!;
  const key = randomUUID(),
    before = agent.propose.mock.calls.length;
  const proposal = await service.propose(ctx, project, link.actionId, {
    idempotencyKey: key,
    approveModelUsage: true,
  });
  expect(
    (
      await service.propose(ctx, project, link.actionId, {
        idempotencyKey: key,
        approveModelUsage: true,
      })
    ).proposalId,
  ).toBe(proposal.proposalId);
  expect(agent.propose.mock.calls.length).toBe(before + 1);
  await expect(
    service.decide(ctx, project, link.actionId, {
      proposalId: proposal.proposalId,
      revisionId: randomUUID(),
      decision: "approve",
    }),
  ).rejects.toMatchObject({ statusCode: 409 });
  await expect(
    service.apply(ctx, project, link.actionId, {
      proposalId: proposal.proposalId,
      revisionId: baseline,
    }),
  ).rejects.toMatchObject({ statusCode: 409 });
  await service.decide(ctx, project, link.actionId, {
    proposalId: proposal.proposalId,
    revisionId: baseline,
    decision: "approve",
  });
  const changed = await service.apply(ctx, project, link.actionId, {
    proposalId: proposal.proposalId,
    revisionId: baseline,
  });
  expect(changed.before).toMatchObject({ repaired: false });
  expect(changed.after).toMatchObject({ repaired: true });
  const rows = (
    await f.database.query(
      "SELECT * FROM action_target_revisions WHERE action_id=$1 ORDER BY created_at,id",
      [link.actionId],
    )
  ).rows;
  expect(rows).toHaveLength(2);
  expect(rows[1].parent_id).toBe(baseline);
  expect(rows[1].content_hash).toBe(revisionHash(rows[1].body));
  await expect(
    f.database.query("UPDATE action_target_revisions SET body='{}' WHERE id=$1", [baseline]),
  ).rejects.toMatchObject({ code: "23514" });
  await expect(
    service.reverify(ctx, project, link.actionId, {
      idempotencyKey: randomUUID(),
      revisionId: changed.revisionId,
      approveProviderCredits: false,
    }),
  ).rejects.toThrow();
  const req = {
    idempotencyKey: randomUUID(),
    revisionId: changed.revisionId,
    approveProviderCredits: true,
  };
  const next = await service.reverify(ctx, project, link.actionId, req);
  expect(await service.reverify(ctx, project, link.actionId, req)).toEqual(next);
  await expect(
    service.rollback(ctx, project, link.actionId, { revisionId: changed.revisionId }),
  ).rejects.toMatchObject({ statusCode: 409 });
  await processor.process(next.id, new AbortController().signal);
  const done = await service.details(ctx, project, link.actionId);
  expect(done.cycle.state).toBe("verified_resolution");
  expect((await verification.get(ctx, project, next.id)).previous_id).toBe(first.id);
  expect((await verification.get(ctx, project, next.id)).objective).toBe(
    details.context.objectiveVersion === "technical-faq-v1"
      ? (await verification.get(ctx, project, first.id)).objective
      : "unexpected",
  );
  expect(
    (
      await f.database.query("SELECT status,resolution_method FROM action_items WHERE id=$1", [
        link.actionId,
      ])
    ).rows[0],
  ).toEqual({ status: "done", resolution_method: "browser_verified" });
  expect(
    (
      await f.database.query(
        "SELECT count(*)::int n FROM meter_provider_attempts WHERE id IN ($1,$2)",
        [first.id, next.id],
      )
    ).rows[0].n,
  ).toBe(2);
  expect(
    (
      await f.database.query(
        "SELECT count(*)::int n FROM meter_provider_attempts WHERE root_id=$1 AND purpose='action_remediation'",
        [proposal.proposalId],
      )
    ).rows[0].n,
  ).toBe(1);
  const exported = await service.export(ctx, project, link.actionId);
  expect(exported.liveAcceptance).toBe("pending");
  expect(exported.revisions).toHaveLength(2);
  expect(exported.proposals[0].input_hash).toMatch(/^[a-f0-9]{64}$/);
  expect(exported.proposals[0].model_usage).toHaveLength(1);
  expect(exported.proposals[0].modelInputAvailability).toBe("reconstructed_hash_verified");
  const rolled = await service.rollback(ctx, project, link.actionId, {
    revisionId: changed.revisionId,
  });
  expect(rolled.revisionId).not.toBe(baseline);
  expect((await service.details(ctx, project, link.actionId)).cycle.state).toBe("rolled_back");
});
it("never converts screenshot infrastructure failures into correction eligibility", async () => {
  const first = await newInitial();
  await f.database.query(
    "UPDATE verification_runs SET status='provider_error',result=$2 WHERE id=$1",
    [
      first.id,
      { ...emptyResult("provider_error", "infra_error.screenshot_failed"), resultCode: 510 },
    ],
  );
  const { actionId } = await service.link(ctx, project, {
    attemptId: first.id,
    includeSynthetic: true,
  });
  expect((await service.details(ctx, project, actionId)).eligibility).toMatchObject({
    kind: "provider_error",
    canPropose: false,
  });
  await expect(
    service.propose(ctx, project, actionId, {
      idempotencyKey: randomUUID(),
      approveModelUsage: true,
    }),
  ).rejects.toMatchObject({ statusCode: 409 });
});
it("rejects expired-evidence approval and removes decision details at read time", async () => {
  const first = await newInitial(),
    { actionId } = await service.link(ctx, project, {
      attemptId: first.id,
      includeSynthetic: true,
    });
  const d = await service.details(ctx, project, actionId);
  const p = await service.propose(ctx, project, actionId, {
    idempotencyKey: randomUUID(),
    approveModelUsage: true,
  });
  await f.database.query(
    "UPDATE verification_runs SET evidence_until=now()-interval '1 second' WHERE id=$1",
    [first.id],
  );
  await expect(
    service.decide(ctx, project, actionId, {
      proposalId: p.proposalId,
      revisionId: d.cycle.current_revision_id,
      decision: "approve",
    }),
  ).rejects.toMatchObject({ statusCode: 409 });
  expect((await service.details(ctx, project, actionId)).proposals[0].decision).toBeNull();
  expect((await service.export(ctx, project, actionId)).proposals[0].decision).toBeNull();
});
it("rejects untrusted model commands and never replays an admitted model request", async () => {
  const first = await newInitial(),
    { actionId } = await service.link(ctx, project, {
      attemptId: first.id,
      includeSynthetic: true,
    });
  invalidModel = true;
  const key = randomUUID(),
    before = agent.propose.mock.calls.length;
  await expect(
    service.propose(ctx, project, actionId, { idempotencyKey: key, approveModelUsage: true }),
  ).rejects.toMatchObject({ code: "REMEDIATION_MODEL_FAILED" });
  await expect(
    service.propose(ctx, project, actionId, { idempotencyKey: key, approveModelUsage: true }),
  ).resolves.toMatchObject({ reused: true });
  expect(agent.propose.mock.calls.length).toBe(before + 1);
  expect((await service.details(ctx, project, actionId)).cycle.state).toBe("manual_review");
  invalidModel = false;
});
it("keeps provider errors and inconclusive re-tests unresolved", async () => {
  for (const resultMode of ["error", "inconclusive"]) {
    const p = await prepare();
    const next = await service.reverify(ctx, project, p.action, {
      idempotencyKey: randomUUID(),
      revisionId: p.revision,
      approveProviderCredits: true,
    });
    mode = resultMode;
    await processor.process(next.id, new AbortController().signal);
    mode = "normal";
    const d = await service.details(ctx, project, p.action);
    expect(d.cycle.state).toBe(resultMode === "error" ? "provider_error" : "inconclusive");
    expect(
      (await f.database.query("SELECT status FROM action_items WHERE id=$1", [p.action])).rows[0]
        .status,
    ).toBe("todo");
  }
});
it("feeds failed correction history to a revised manual-review proposal and bounds iterations", async () => {
  const p = await prepare(),
    next = await service.reverify(ctx, project, p.action, {
      idempotencyKey: randomUUID(),
      revisionId: p.revision,
      approveProviderCredits: true,
    });
  mode = "failure";
  await processor.process(next.id, new AbortController().signal);
  mode = "normal";
  expect((await service.details(ctx, project, p.action)).cycle.state).toBe(
    "correction_unsuccessful",
  );
  const q = await service.propose(ctx, project, p.action, {
    idempotencyKey: randomUUID(),
    approveModelUsage: true,
  });
  const latest = await service.details(ctx, project, p.action);
  expect(latest.proposals[0].decision.operation).toBe("manual_review");
  expect(JSON.stringify(reviewedInputs.at(-1))).toContain("restore_faq");
  await service.decide(ctx, project, p.action, {
    proposalId: q.proposalId,
    revisionId: p.revision,
    decision: "reject",
  });
  await expect(
    service.propose(ctx, project, p.action, {
      idempotencyKey: randomUUID(),
      approveModelUsage: true,
    }),
  ).rejects.toMatchObject({ statusCode: 409 });
});
it("corrects the persisted numerical claim while preserving source evidence and citation provenance", async () => {
  mode = "normal";
  await citations.createDemos(ctx, project);
  const record = (await citations.list(ctx, project, "demos")).records.find(
    (r) => r.scenario === "numerical",
  )!;
  const first = await citations.submit(ctx, project, "demos", record.id, {
    idempotencyKey: randomUUID(),
    approveProviderCredits: true,
  });
  await processor.process(first.id, new AbortController().signal);
  const initial = await citations.attempt(ctx, project, "demos", record.id, first.id);
  expect(initial.dimensions.claimSupport).toBe("contradicted");
  const { actionId } = await service.link(ctx, project, {
    attemptId: first.id,
    includeSynthetic: true,
  });
  const d = await service.details(ctx, project, actionId),
    p = await service.propose(ctx, project, actionId, {
      idempotencyKey: randomUUID(),
      approveModelUsage: true,
    });
  await service.decide(ctx, project, actionId, {
    proposalId: p.proposalId,
    revisionId: d.cycle.current_revision_id,
    decision: "approve",
  });
  const changed = await service.apply(ctx, project, actionId, {
    proposalId: p.proposalId,
    revisionId: d.cycle.current_revision_id,
  });
  const next = await service.reverify(ctx, project, actionId, {
    idempotencyKey: randomUUID(),
    revisionId: changed.revisionId,
    approveProviderCredits: true,
  });
  await processor.process(next.id, new AbortController().signal);
  const current = await citations.attempt(ctx, project, "demos", record.id, next.id);
  expect(current.dimensions.claimSupport).toBe("supported");
  expect(current.target).toBe(initial.target);
  expect(current.dimensions.evidence?.contentHash).toBe(initial.dimensions.evidence?.contentHash);
  expect((await service.details(ctx, project, actionId)).cycle.state).toBe("verified_resolution");
  expect((await f.database.query("SELECT count(*)::int n FROM citations")).rows[0].n).toBe(0);
});
it("guards model admission, foreign references and rollback history", async () => {
  const first = await newInitial(),
    { actionId } = await service.link(ctx, project, {
      attemptId: first.id,
      includeSynthetic: true,
    });
  const noBudget = new ActionRemediationService(
    f.runtime,
    config,
    verification,
    technical,
    citations,
    agent,
    2,
    0,
  );
  await expect(
    noBudget.propose(ctx, project, actionId, {
      idempotencyKey: randomUUID(),
      approveModelUsage: true,
    }),
  ).rejects.toMatchObject({ code: "REMEDIATION_MODEL_BUDGET" });
  await expect(
    service.link(other, otherProject, { attemptId: first.id, includeSynthetic: true }),
  ).rejects.toMatchObject({ statusCode: 404 });
  await expect(
    f.database.query(
      "UPDATE verification_runs SET fixture_revision_id=gen_random_uuid() WHERE id=$1",
      [first.id],
    ),
  ).rejects.toThrow();
  const { readFile } = await import("node:fs/promises");
  await expect(
    f.database.query(await readFile("./drizzle/rollback/0067_action_remediation.sql", "utf8")),
  ).rejects.toThrow("Preserve action remediation history");
  await f.database.query("ROLLBACK");
});

it("reuses a customer citation action by persisted URL without inventing a claim association", async () => {
  const run = randomUUID(),
    answer = randomUUID(),
    citation = randomUUID(),
    action = randomUUID(),
    attempt = randomUUID();
  await f.database.query(
    "INSERT INTO monitoring_runs(id,tenant_id,project_id,batch_key,item_key,request,status) VALUES($1,$2,$3,'remediation','remediation','{}','succeeded')",
    [run, ctx.tenantId, project],
  );
  await f.database.query(
    "INSERT INTO answers(id,tenant_id,project_id,run_id,engine,text,text_hash,has_citations) VALUES($1,$2,$3,$4,'gemini','Synthetic persisted answer','remediation',true)",
    [answer, ctx.tenantId, project, run],
  );
  await f.database.query(
    "INSERT INTO citations(id,tenant_id,project_id,answer_id,url,normalized_url,domain) VALUES($1,$2,$3,$4,'https://example.test/citation','https://example.test/citation','example.test')",
    [citation, ctx.tenantId, project, answer],
  );
  await f.database.query(
    "INSERT INTO action_items(id,tenant_id,project_id,title,description,category,source_module,dedup_key) VALUES($1,$2,$3,'Existing citation action','Customer workflow preserved','citation','M6','M6:broken_citation:https://example.test/citation')",
    [action, ctx.tenantId, project],
  );
  await f.database.query(
    "INSERT INTO verification_runs(id,tenant_id,project_id,user_id,request_key,provider,target,objective_version,objective_text,expected,status,reserved,citation_id,citation_context) VALUES($1,$2,$3,$4,$5,'kane','savoir:fixture/citation-broken-v1','citation-source-v1','Registered policy','observed','inconclusive',0,$6,$7)",
    [
      attempt,
      ctx.tenantId,
      project,
      ctx.userId,
      randomUUID(),
      citation,
      {
        claim: null,
        claimId: null,
        claimContext: null,
        claimVersion: "original",
        semanticApproved: false,
        sourceIdentity: "Persisted citation",
      },
    ],
  );
  expect(await service.link(ctx, project, { attemptId: attempt })).toEqual({ actionId: action });
  const detail = await service.details(ctx, project, action);
  expect(detail.context.source).toMatchObject({
    kind: "citation",
    citationId: citation,
    answerId: answer,
    runId: run,
  });
  expect(detail.revisions).toHaveLength(0);
  await expect(
    service.propose(ctx, project, action, {
      idempotencyKey: randomUUID(),
      approveModelUsage: true,
    }),
  ).rejects.toMatchObject({ statusCode: 409 });
});
it("does not resolve cancelled, expired or mismatched tested revisions", async () => {
  for (const failure of ["expired", "mismatched", "cancelled"]) {
    const p = await prepare(),
      next = await service.reverify(ctx, project, p.action, {
        idempotencyKey: randomUUID(),
        revisionId: p.revision,
        approveProviderCredits: true,
      });
    if (failure === "cancelled") await service.cancel(ctx, project, p.action);
    else {
      await processor.process(next.id, new AbortController().signal);
      if (failure === "expired")
        await f.database.query(
          "UPDATE verification_runs SET evidence_until=now()-interval '1 second' WHERE id=$1",
          [next.id],
        );
      else
        await f.database.query(
          "UPDATE verification_runs SET result=jsonb_set(result,'{testedRevision,hash}',to_jsonb($2::text)) WHERE id=$1",
          [next.id, "0".repeat(64)],
        );
    }
    const detail = await service.details(ctx, project, p.action);
    expect(detail.cycle.state).toBe(failure === "cancelled" ? "cancelled" : "inconclusive");
    expect(
      (await f.database.query("SELECT resolution_method FROM action_items WHERE id=$1", [p.action]))
        .rows[0].resolution_method,
    ).toBe("manual");
  }
});

it("preserves cancellation that arrives while a re-test is being dispatched", async () => {
  const p = await prepare(),
    submit = verification.submit.bind(verification);
  const spy = vi.spyOn(verification, "submit").mockImplementationOnce(async (...args) => {
    const id = await submit(...args);
    await service.cancel(ctx, project, p.action);
    return id;
  });
  try {
    const next = await service.reverify(ctx, project, p.action, {
      idempotencyKey: randomUUID(),
      revisionId: p.revision,
      approveProviderCredits: true,
    });
    expect((await service.details(ctx, project, p.action)).cycle.state).toBe("cancelled");
    expect((await verification.get(ctx, project, next.id)).status).toBe("cancelled");
  } finally {
    spy.mockRestore();
  }
});
