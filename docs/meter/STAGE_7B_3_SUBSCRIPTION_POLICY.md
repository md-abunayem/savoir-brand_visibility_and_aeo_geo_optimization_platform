# Subscription lifecycle for proposed cohorts

**PROPOSED.** Use USD monthly service periods from the verified invoice, with UTC half-open boundaries. One-time passes and acquisition grants have no recurring renewal. A subscription ID alone confers no paid entitlement. Bind every grant and subscription period to an immutable published version and denomination. Legacy Starter/Growth/Enterprise and the existing manual top-up keep current Stripe mapping, grant cadence and wallet.

| Trigger and transition | Payment | Entitlement and credit effect |
|---|---|---|
| Verified new workspace → Free | None | One acquisition grant per eligible tenant, manual preview for seven days; no repeat on reinstall. Apply anti-abuse budget and verification. |
| Free → evaluation pending → pass active | Brand $5 once, confirmed paid object | One seven-day evaluation grant per eligible tenant. No conversion or recurring checkout by default. |
| Checkout created, redirected, abandoned or unpaid | Pending or none | Zero grant. Retain existing rights. Link pending events and retry reconciliation when linkage arrives. |
| New paid subscription or period renewal | Verified paid invoice for mapped price, currency, interval, tenant and period | Grant once per financial object/category. Activate period entitlements. Duplicate delivery returns original disposition. |
| Allowance expiry | No payment | New plan lots expire at period end; no rollover of unused units. Spend earliest-expiring eligible lot first. Held units remain pinned until terminal; released expired units return to expired lot. |
| Upgrade/downgrade requested | Schedule change at next paid renewal | Display estimated next price, no immediate proration or full second grant. Excess projects become read-only by owner-selected priority. Preserve history and earlier holds. |
| Cancellation requested → ended | Stop renewal at period end | Rights continue through paid period; stop future schedules at end. Preserve access to receipts and account export under retention rules. |
| Payment fails → past due | Dunning by existing payment service | After paid-through time permit seven days read-only recovery, no new holds or grant. Resolve prior holds under original policy. Cancel/restrict after grace. |
| Reactivation | Confirm new paid period or verified settlement of outstanding invoice | Restore eligible rights once; no duplicate settlement or reset grant. A late event cannot revive a later canceled state. |
| Manual top-up | Only an approved same-denomination SKU and settled payment | Separate purchased lot, proposed no expiry subject to Finance/legal review. Preserve on cancellation, allow use only with eligible active access. No conversion to cash or legacy units. |
| Promotional credit | Authorized, budgeted campaign, no payment | Isolate source, campaign limit and disclosed expiry. Never disguise promotional grants as purchased funds. |
| Refund request → pending → settled/reversed | Merchant reviewer verifies refundable payment, amount and refund/dispute object | Freeze disputed unused lot, stop new exposure. Cap cumulative reversal at original settled amount; record consumed exposure separately for manual resolution. Never debit below zero. On dispute win release freeze or reverse only prior adjustment. |
| Annual, recurring trial, auto-recharge | Deferred; no sale or charge | Future annual proposals require invoicing and monthly grant timing. No trial auto-conversion. Future recharge needs revocable consent, pack, trigger, maximum frequency and period cap, decline stop and unique payment command. |

**Terminology.** Proration is a time-based adjustment for a mid-period change. Rollover carries unused allowance into a later period. A liability is an outstanding obligation, such as service still owed on prepaid units. Revenue recognition determines when that obligation is earned as revenue; receipt of cash and issuance of credits are separate events. Finance must approve accounting treatment, tax, retention and refund terms for each selling jurisdiction.
