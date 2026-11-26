"use client";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
const path = "/v1/operator/meter/stripe-test";
type Snapshot = {
  connected: boolean;
  canReadLines?: boolean;
  entries: {
    event_id: string;
    kind: string;
    object_id: string | null;
    outcome: string;
    currency: string | null;
    amount_minor: string | null;
    test_monitoring_units: number | null;
  }[];
};
export function MeterStripeTest({
  versions,
}: {
  versions: { id: string; label: string }[];
}) {
  const [data, setData] = useState<Snapshot | null>(null),
    [version, setVersion] = useState(""),
    [price, setPrice] = useState("");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api
      .request<Snapshot>(path, { signal: controller.signal })
      .then(setData)
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Could not load test reconciliation.");
      });
    return () => controller.abort();
  }, []);
  return (
    <section aria-label="Stripe sandbox">
      <h2>Stripe sandbox</h2>
      <p>
        Finance approval is required to reconcile a draft plan. Cancellation,
        proration, rollover and expiry await policy approval. Refunds and
        disputes require reconciliation. Live charging is disabled for these
        mappings.
      </p>
      {data && !data.connected && (
        <p>
          Mapping requires a confirmed test account and dedicated signing
          secret.
        </p>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMessage("");
          try {
            await api.request(path + "/mappings", {
              method: "POST",
              body: { version: version || null, price },
            });
            setMessage("Test mapping recorded.");
            setData(await api.request<Snapshot>(path));
          } catch (e) {
            setMessage(e instanceof Error ? e.message : "Mapping failed.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Test SKU{" "}
          <select value={version} onChange={(e) => setVersion(e.target.value)}>
            <option value="">Existing 1,000-credit top-up</option>
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Signed test Price ID{" "}
          <input
            required
            pattern="price_[A-Za-z0-9_]+"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <button disabled={busy || !data?.connected}>
          Map existing test price
        </button>
      </form>
      <p role="status">{message}</p>
      {data?.entries.length ? (
        <table>
          <caption>Recent signed test events</caption>
          <thead>
            <tr>
              <th>Event</th>
              <th>Object</th>
              <th>Amount (minor units)</th>
              <th>Reconciliation</th>
              <th>Test monitoring credits</th>
            </tr>
          </thead>
          <tbody>
            {data.entries.map((e) => (
              <tr key={e.event_id}>
                <td>{e.kind}</td>
                <td>{e.object_id}</td>
                <td>
                  {e.amount_minor === null
                    ? "Unknown"
                    : e.amount_minor + " " + (e.currency ?? "unknown currency")}
                </td>
                <td>
                  {e.outcome}
                  {data.canReadLines &&
                    e.kind.startsWith("checkout.session.") &&
                    e.outcome === "missing eligible price mapping" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await api.request(path + "/lines", {
                              method: "POST",
                              body: { event: e.event_id },
                            });
                            setData(await api.request<Snapshot>(path));
                            setMessage("Test line evidence attached.");
                          } catch (error) {
                            setMessage(
                              error instanceof Error
                                ? error.message
                                : "Test read failed.",
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        Read test line items
                      </button>
                    )}
                </td>
                <td>{e.test_monitoring_units ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>No test events available.</p>
      )}
    </section>
  );
}
