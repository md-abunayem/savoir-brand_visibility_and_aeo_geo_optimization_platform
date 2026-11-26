import { validateRevision, type FixtureRevision } from "./fixture-revision.js";
import { citationFixture, hashText, type SourceReceipt } from "./citation-contract.js";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { objective, fixtureTarget } from "./contract.js";
import { registeredObjective, type FixtureTarget } from "./registry.js";

// The provider owns the listener for its entire lifetime. No caller-supplied host, HTML or redirects.
export async function startFixture(
  target: FixtureTarget = fixtureTarget,
  revision?: FixtureRevision,
) {
  if (!registeredObjective(target)) throw new Error("unregistered_fixture");
  const document = revision ? validateRevision(target, revision).document : null;
  const fixed = document ? document.repaired : target.includes("-fixed-");
  const scenario = target.split("/")[1].split("-")[0];
  const citation = citationFixture(target);
  if (citation && document) {
    citation.claim = document.claim!;
    if (document.repaired) {
      citation.status = 200;
      citation.title = citation.expectedTitle;
      citation.excerpt = citationFixture("savoir:fixture/citation-numerical-v1")!.excerpt;
      citation.redirect = false;
    }
  }
  let sourceReceipt: SourceReceipt | null = null,
    redirectObserved = false;
  const server = createServer((req, res) => {
    if (citation) {
      if (req.method !== "GET" || !["/", "/source", "/archive"].includes(req.url ?? "")) {
        res.writeHead(404).end();
        return;
      }
      const headers = {
        "Content-Type": "text/html;charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
        "Cache-Control": "no-store",
      };
      if (req.url === "/") {
        res
          .writeHead(200, headers)
          .end(
            "<!doctype html><html lang=en><title>Savoir citation fixture</title><p>" +
              citation.context +
              "</p><main><p>" +
              citation.claim +
              '</p></main><a href="/source">Open cited study</a></html>',
          );
        return;
      }
      if (req.url === "/source" && citation.redirect) {
        redirectObserved = true;
        res.writeHead(302, { ...headers, Location: "/archive" }).end();
        return;
      }
      if (req.url === "/archive" && !citation.redirect) {
        res.writeHead(404).end();
        return;
      }
      const title =
        citation.status === 404
          ? "Destination unavailable"
          : citation.status === 403
            ? "Access restricted"
            : citation.title;
      const excerpt = citation.status === 200 ? citation.excerpt : "";
      const html =
        "<!doctype html><html lang=en><title>" +
        title +
        "</title><h1>" +
        title +
        "</h1><main><p>" +
        excerpt +
        "</p></main></html>";
      sourceReceipt = {
        path: req.url as "/source" | "/archive",
        title,
        excerpt,
        status: citation.status,
        redirected: redirectObserved,
        contentHash: hashText(html),
        observedAt: new Date().toISOString(),
      };
      res.writeHead(citation.status, headers).end(html);
      return;
    }
    if (req.method !== "GET" || !["/", "/destination"].includes(req.url ?? "")) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(scenario === "navigation" && !fixed && req.url === "/destination" ? 404 : 200, {
      "Content-Type": "text/html;charset=utf-8",
      "Content-Security-Policy":
        "default-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
      "Cache-Control": "no-store",
    });
    let body = "<h1>Savoir expected heading</h1><main>Savoir expected content</main>";
    if (scenario === "navigation") {
      body =
        req.url === "/destination"
          ? fixed
            ? "<main>Savoir guide content</main>"
            : "<h1>Destination unavailable</h1>"
          : '<a href="/destination">Read the guide</a>';
    } else if (scenario === "faq") {
      body = fixed
        ? "<details><summary>How does Savoir work?</summary><p>Savoir verifies with evidence.</p></details>"
        : '<button type="button">How does Savoir work?</button>';
    } else if (!fixed && scenario === "render")
      body = "<main>Expected content is unavailable</main>";
    else if (!fixed && scenario === "heading") body = "<main>Savoir expected content</main>";
    res.end(
      "<!doctype html><html lang=en><title>" + objective.expected + "</title>" + body + "</html>",
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    citationReceipt: () => sourceReceipt,
    url: "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/",
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
