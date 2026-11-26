// Simulated Kane executable and LLM responses. Real PostgreSQL, Node subprocess and controlled HTTP fixture.
import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import { zipSync, strToU8 } from "fflate";
import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { createDatabaseFixture } from "./database-fixture.js";
import { withTenantClient } from "../../src/db/tenant.js";
import { verificationConfig } from "../../src/services/verification/config.js";
import { VerificationService } from "../../src/services/verification/service.js";
import { VerificationProcessor } from "../../src/services/verification/processor.js";
import { KaneProvider } from "../../src/services/verification/kane.js";
import { CitationVerificationService } from "../../src/services/analytics/citation-verification.service.js";
import { configureShadow, shadowFetch } from "../../src/services/meter/observation.js";
import {
  pilotExcerpt,
  type CitationScenario,
} from "../../src/services/verification/citation-contract.js";
let f: Awaited<ReturnType<typeof createDatabaseFixture>>,
  dispatch: Pool,
  dir: string,
  service: CitationVerificationService,
  processor: VerificationProcessor;
const ctx = { tenantId: randomUUID(), userId: randomUUID() },
  other = { tenantId: randomUUID(), userId: randomUUID() };
const project = randomUUID(),
  otherProject = randomUUID(),
  answer = randomUUID(),
  citation = randomUUID();
const role = "citation_verify_" + randomUUID().replaceAll("-", "");
const store = {
  put: vi.fn().mockResolvedValue("b".repeat(64)),
  get: vi.fn().mockResolvedValue({ simulated: true }),
  remove: vi.fn(),
};
const reviewer = {
  review: vi.fn(async () => {
    const transport: typeof fetch = async () =>
      Response.json({
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
      });
    await shadowFetch(
      "gemini.generate",
      "fixture",
      transport,
      false,
    )("https://generativelanguage.googleapis.com/v1beta/models/fixture:generateContent");
    return {
      classification: "supported" as const,
      quote: pilotExcerpt,
      explanation: "The simulated reviewer matches one fifth to 20% within the same pilot context.",
      nextAction: "review_evidence" as const,
    };
  }),
};
let settings: ReturnType<typeof verificationConfig>;
beforeAll(async () => {
  f = await createDatabaseFixture();
  for (const [c, p] of [
    [ctx, project],
    [other, otherProject],
  ] as const) {
    await f.database.query("INSERT INTO users(id,email,name) VALUES($1,$2,'fixture')", [
      c.userId,
      c.userId + "@example.test",
    ]);
    await f.database.query("INSERT INTO tenants(id,name) VALUES($1,'fixture')", [c.tenantId]);
    await f.database.query(
      "INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,'owner')",
      [c.tenantId, c.userId],
    );
    await f.database.query(
      "INSERT INTO projects(id,tenant_id,brand_name,domain,status) VALUES($1,$2,'fixture','example.test','active')",
      [p, c.tenantId],
    );
  }
  const run = randomUUID();
  await f.database.query(
    "INSERT INTO monitoring_runs(id,tenant_id,project_id,batch_key,item_key,request,status) VALUES($1,$2,$3,'fixture','fixture','{}','succeeded')",
    [run, ctx.tenantId, project],
  );
  await f.database.query(
    "INSERT INTO answers(id,tenant_id,project_id,run_id,engine,text,text_hash,has_citations) VALUES($1,$2,$3,$4,'gemini','An answer with an independently extracted claim','fixture',true)",
    [answer, ctx.tenantId, project, run],
  );
  await f.database.query(
    "INSERT INTO citations(id,tenant_id,project_id,answer_id,url,normalized_url,domain) VALUES($1,$2,$3,$4,'https://example.test/source','https://example.test/source','example.test')",
    [citation, ctx.tenantId, project, answer],
  );
  await f.database.query(
    "INSERT INTO claims(tenant_id,project_id,answer_id,entity_name,claim_text,theme) VALUES($1,$2,$3,'Fixture','An extracted claim is not implicitly linked to every citation','other')",
    [ctx.tenantId, project, answer],
  );
  await f.database.query(
    "CREATE ROLE " + role + " NOLOGIN IN ROLE savoir_runtime,savoir_verification_worker",
  );
  dispatch = new Pool({
    connectionString: f.database.options.connectionString,
    options: "-c role=" + role,
  });
  configureShadow(dispatch, "synthetic", "node");
  dir = await mkdtemp(join(tmpdir(), "savoir-citation-simulated-"));
  const bin = join(dir, "bin"),
    auth = join(dir, "auth"),
    profile = join(auth, "profiles", "fixture", "prod");
  await mkdir(bin);
  await mkdir(profile, { recursive: true });
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({ name: "@testmuai/kane-cli", version: "0.10.9" }),
  );
  await writeFile(join(profile, "credentials"), "synthetic fixture credential");
  await writeFile(
    join(auth, "config.json"),
    JSON.stringify({ active_profile: "fixture", default_env: "prod" }),
  );
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC",
    "base64",
  );
  const pack = Buffer.from(
    zipSync({
      "run.yaml": strToU8("simulated: true"),
      "tests/a/result.yaml": strToU8("simulated: true"),
      "tests/a/steps/1-source/screenshot.png": png,
      "tests/a/steps/1-source/failure.yaml": strToU8("simulated failure record"),
    }),
  );
  const entry = join(bin, "kane-cli.cjs");
  await writeFile(
    entry,
    [
      "// Simulated CLI only. This program does not run Kane, Chrome or an LLM.",
      "const fs=require('node:fs'),path=require('node:path');",
      "if(process.argv[2]==='whoami'){console.log('basic');process.exit(0);}",
      "if(process.env.DATABASE_URL||process.env.GEMINI_API_KEY||process.env.S3_SECRET_ACCESS_KEY)process.exit(2);",
      "(async()=>{",
      "const target=process.argv[process.argv.indexOf('--url')+1];",
      "const response=await fetch(target+'source');const html=await response.text();",
      "const title=/<title>(.*?)<\\/title>/.exec(html)?.[1]??'';const excerpt=/<main><p>(.*?)<\\/p><\\/main>/.exec(html)?.[1]??'';",
      "const out=path.join(process.env.USERPROFILE,'.testmuai','kaneai','sessions','simulated','evidence');fs.mkdirSync(out,{recursive:true});",
      "fs.writeFileSync(path.join(out,'simulated.evidence'),Buffer.from('" +
        pack.toString("base64") +
        "','base64'));",
      "const passed=response.ok&&title==='Savoir Pilot Study';",
      "console.log(JSON.stringify({type:'stream_start',surface:'run',cli_version:'0.10.9',v:1}));",
      "console.log(JSON.stringify({step:1,status:passed?'done':'failed'}));",
      "console.log(JSON.stringify({type:'run_end',status:passed?'passed':'failed',result_code:passed?100:710,duration:1,credits_consumed:1.5,final_state:{citation_state:'observed',source_title:title,source_excerpt:excerpt,source_path:new URL(response.url).pathname}}));",
      "process.exitCode=passed?0:1;})();",
    ].join("\n"),
  );
  settings = verificationConfig({
    NODE_ENV: "development",
    VERIFICATION_ENABLED: "true",
    VERIFICATION_DEV_FIXTURE: "true",
    VERIFICATION_CREDIT_BUDGET: "1000",
    VERIFICATION_CREDIT_RESERVATION: "10",
    VERIFICATION_CONCURRENCY: "4",
    VERIFICATION_KANE_ENTRY: entry,
    VERIFICATION_KANE_AUTH_DIR: auth,
  });
  service = new CitationVerificationService(
    f.runtime,
    settings,
    new VerificationService(f.runtime, settings, store),
    true,
  );
  processor = new VerificationProcessor(dispatch, settings, new KaneProvider(settings), store, {
    reviewer,
    model: "fixture",
  });
}, 120000);
afterAll(async () => {
  await dispatch?.end();
  if (f) {
    await f.database.query("DROP ROLE IF EXISTS " + role);
    await f.close();
  }
  if (dir) await rm(dir, { recursive: true, force: true });
}, 120000);
const request = () => ({ idempotencyKey: randomUUID(), approveProviderCredits: true });
async function demo(scenario: CitationScenario) {
  const list = await service.list(ctx, project, "demos");
  return list.records.find((r: Record<string, unknown>) => r.scenario === scenario)!.id as string;
}
it("keeps real citations, extracted claims and synthetic records separate and denies customer execution", async () => {
  const before = (await f.database.query("SELECT count(*)::int AS n FROM citations")).rows[0].n;
  await service.createDemos(ctx, project);
  await service.createDemos(ctx, project);
  expect((await service.list(ctx, project, "demos")).records).toHaveLength(7);
  expect((await f.database.query("SELECT count(*)::int AS n FROM citations")).rows[0].n).toBe(
    before,
  );
  const record = await service.details(ctx, project, "records", citation);
  expect(record.record).toMatchObject({ answer_id: answer, original_claim: null, claim_id: null });
  expect(record.capability).toMatchObject({
    available: false,
    code: "CUSTOMER_EXECUTION_NOT_QUALIFIED",
  });
  await expect(service.submit(ctx, project, "records", citation, request())).rejects.toMatchObject({
    code: "CUSTOMER_EXECUTION_NOT_QUALIFIED",
  });
  await expect(service.details(other, otherProject, "records", citation)).rejects.toMatchObject({
    statusCode: 404,
  });
  await expect(service.details(ctx, otherProject, "records", citation)).rejects.toMatchObject({
    statusCode: 404,
  });
  expect(await service.summary(ctx, project, { days: 7, engine: "openai" })).toMatchObject({
    eligible: 0,
  });
  expect(
    (await service.list(ctx, project, "records", { days: 7, engine: "openai" })).records,
  ).toHaveLength(0);
  expect(await service.summary(ctx, project)).toMatchObject({
    eligible: 1,
    unverified: 1,
    accessible: 0,
  });
  expect(
    await withTenantClient(
      f.runtime,
      ctx,
      async (db) => (await db.query("SELECT id FROM citation_verification_demos")).rowCount,
    ),
  ).toBe(0);
});
it("links contradictory and corrected claims through the actual adapter using a simulated executable", async () => {
  const id = await demo("numerical"),
    body = request();
  const first = await service.submit(ctx, project, "demos", id, body);
  expect(await service.submit(ctx, project, "demos", id, body)).toEqual(first);
  await expect(service.submit(ctx, project, "demos", id, request())).rejects.toMatchObject({
    code: "VERIFICATION_ALREADY_RUNNING",
  });
  await Promise.all([
    processor.process(first.id, new AbortController().signal),
    processor.process(first.id, new AbortController().signal),
  ]);
  const original = await service.attempt(ctx, project, "demos", id, first.id);
  expect(original.dimensions).toMatchObject({
    accessibility: "accessible",
    integrity: "verified",
    claimSupport: "contradicted",
  });
  expect(original.handoff).toMatchObject({
    citationId: null,
    syntheticCitationId: id,
    attemptId: first.id,
  });
  await service.evidence(ctx, project, "demos", id, first.id);
  expect(store.get).toHaveBeenCalled();
  await expect(service.evidence(other, otherProject, "demos", id, first.id)).rejects.toMatchObject({
    statusCode: 404,
  });
  const second = await service.submit(ctx, project, "demos", id, {
    ...request(),
    previousAttemptId: first.id,
    variant: "corrected",
  });
  await processor.process(second.id, new AbortController().signal);
  const corrected = await service.attempt(ctx, project, "demos", id, second.id);
  expect(corrected.dimensions.claimSupport).toBe("supported");
  expect(corrected.dimensions.evidence?.contentHash).toBe(
    original.dimensions.evidence?.contentHash,
  );
  expect(corrected.citation_context?.claim).not.toBe(original.citation_context?.claim);
  expect(corrected.previous_id).toBe(first.id);
  expect(corrected.objective_version).toBe(original.objective_version);
  expect((await service.details(ctx, project, "demos", id)).history).toHaveLength(2);
  expect(reviewer.review).not.toHaveBeenCalled();
  expect(
    (
      await f.database.query(
        "SELECT count(*)::int n FROM meter_provider_outbox WHERE attempt_id=$1",
        [first.id],
      )
    ).rows[0].n,
  ).toBe(2);
}, 60000);
it("preserves independent accessibility and identity outcomes and separately meters approved semantic analysis", async () => {
  for (const [scenario, access, integrity, support] of [
    ["broken", "broken_destination", "unknown", "insufficient_evidence"],
    ["unrelated", "accessible", "unexpected_destination", "unsupported"],
    ["partial", "accessible", "verified", "partially_supported"],
    ["redirect", "redirect_detected", "verified", "supported"],
    ["restricted", "access_restricted", "unknown", "insufficient_evidence"],
  ] as const) {
    const id = await demo(scenario),
      run = await service.submit(ctx, project, "demos", id, request());
    await processor.process(run.id, new AbortController().signal);
    expect((await service.attempt(ctx, project, "demos", id, run.id)).dimensions).toMatchObject({
      accessibility: access,
      integrity,
      claimSupport: support,
    });
  }
  const id = await demo("supporting"),
    run = await service.submit(ctx, project, "demos", id, {
      ...request(),
      approveSemanticAnalysis: true,
    });
  await processor.process(run.id, new AbortController().signal);
  expect((await service.attempt(ctx, project, "demos", id, run.id)).dimensions).toMatchObject({
    claimSupport: "supported",
    analysis: { method: "llm" },
  });
  expect(reviewer.review).toHaveBeenCalledTimes(1);
  const receipts = await f.database.query(
    "SELECT endpoint,purpose FROM meter_provider_attempts WHERE root_id=$1 ORDER BY endpoint",
    [run.id],
  );
  expect(receipts.rows).toEqual([
    { endpoint: "gemini.generate", purpose: "citation_claim_support" },
    { endpoint: "kane.run", purpose: "verification" },
  ]);
  expect(await service.summary(ctx, project)).toMatchObject({
    eligible: 1,
    unverified: 1,
    active: 0,
  });
}, 120000);
it("rejects implicit approvals, budgets and incompatible provenance and preserves queued cancellation", async () => {
  const id = await demo("supporting");
  await expect(
    service.submit(ctx, project, "demos", id, { ...request(), approveProviderCredits: false }),
  ).rejects.toThrow();
  const disabledSettings = verificationConfig({});
  const disabled = new CitationVerificationService(
    f.runtime,
    disabledSettings,
    new VerificationService(f.runtime, disabledSettings),
  );
  await expect(disabled.submit(ctx, project, "demos", id, request())).rejects.toMatchObject({
    code: "VERIFICATION_DISABLED",
  });
  const noBudget = { ...settings, VERIFICATION_CREDIT_BUDGET: 0 };
  await expect(
    new CitationVerificationService(
      f.runtime,
      noBudget,
      new VerificationService(f.runtime, noBudget),
    ).submit(ctx, project, "demos", id, request()),
  ).rejects.toMatchObject({ code: "VERIFICATION_BUDGET" });
  const run = await service.submit(ctx, project, "demos", id, request());
  await service.cancel(ctx, project, "demos", id, run.id);
  expect((await service.attempt(ctx, project, "demos", id, run.id)).status).toBe("cancelled");
  await expect(service.attempt(ctx, project, "records", citation, run.id)).rejects.toMatchObject({
    statusCode: 404,
  });
  const client = await f.database.connect();
  try {
    await expect(
      client.query(await readFile("./drizzle/rollback/0066_citation_verification.sql", "utf8")),
    ).rejects.toThrow("Preserve citation verification history");
    await client.query("ROLLBACK");
  } finally {
    client.release();
  }
});

it("redacts evidence immediately on expiry and sweeps the private copy without changing historical analytics", async () => {
  const id = await demo("numerical");
  const history = await service.details(ctx, project, "demos", id),
    attempt = history.history[0].id;
  await f.database.query(
    "UPDATE verification_runs SET evidence_until=now()-interval '1 second' WHERE id=$1",
    [attempt],
  );
  const expired = await service.attempt(ctx, project, "demos", id, attempt);
  expect(expired.evidenceRef).toBeNull();
  expect(expired.dimensions.evidence).toBeNull();
  expect(expired.dimensions.analysis.quote).toBe("");
  await expect(service.evidence(ctx, project, "demos", id, attempt)).rejects.toMatchObject({
    statusCode: 404,
  });
  await processor.expireEvidence();
  expect(store.remove).toHaveBeenCalledWith(ctx.tenantId, project, attempt);
  const saved = (
    await f.database.query(
      "SELECT result->'citation'->'evidence' AS evidence FROM verification_runs WHERE id=$1",
      [attempt],
    )
  ).rows[0];
  expect(saved.evidence).toBeNull();
  expect(await service.summary(ctx, project)).toMatchObject({
    eligible: 1,
    unverified: 1,
    accessible: 0,
  });
});
