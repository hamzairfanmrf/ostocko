# Product Requirements Document — Pharma Procurement Platform

**Version:** MVP v1.1  

**Date:** June 16, 2026  

**Status:** Updated — RFQ & Quotation Phase

---

## 1. Project Overview

**What:** Multi-tenant B2B SaaS platform enabling pharmacies to create RFQs, invite suppliers, collect supplier quotations, compare offers side-by-side, award suppliers, and record procurement outcomes.

**Why:** Pharmacies lack centralized procurement management, resulting in manual processes, inefficient supplier comparison, and missed cost savings (estimated 5-15% potential reduction unrealized).

**Not:** E-commerce marketplace, pharmacy ERP, or inventory management system. This is an RFQ-driven procurement and quotation management workflow.

**Key Assumptions:**

- Product catalogs not standardized — custom requests are the norm
- Quotation comparison is decision-support only — pharmacies retain full decision and awarding authority
- MVP operates in English and French
- No payment settlement between parties in MVP

---

## 2. Business Goals

1. **Reduce procurement cycle time** from days to under 48 hours
2. **Achieve 8-12% cost savings** through systematic supplier comparison
3. **Improve supplier response rates** to 75% within 48 hours
4. **Establish supplier performance metrics** (response rate, pricing competitiveness, fulfillment quality)
5. **Scale to 100 pharmacy + 200 supplier organizations** within 6 months

---

## 3. Users & Roles

Role  |  Key Responsibilities  |  Access Level

**Platform Admin**  |  Manage all organizations, subscriptions, platform config  |  Full platform access

**Pharmacy Owner**  |  Manage pharmacy org, users, procurement, finalize decisions  |  Own org only

**Pharmacy Staff**  |  Create RFQs, review and compare quotations  |  Own org, limited

**Supplier Owner**  |  Manage supplier org, users, submit quotations  |  Own org only

**Supplier Staff**  |  Submit and edit quotations  |  Own org, limited

**Authentication:** Email/password. 2FA mandatory for Platform Admin, optional for org owners.

---

## 4. Core Workflow

```
Pharmacy creates RFQ (header + line items)
↓
Pharmacy invites selected suppliers
↓
Suppliers receive notification; participation tracked (Invited → Viewed → Started → Submitted / Declined / Expired)
↓
Suppliers submit quotations (pricing, discounts, free units, availability, expiry, lead time); revisable until procurement is finalized
↓
Pharmacy compares quotations side-by-side (pricing, availability, lead time, expiry)
↓
Pharmacy allocates each item's requested quantity across one or more suppliers (award allocations — single, multi, partial, or quantity-split)
↓
Pharmacy records procurement outcome per allocation (awarded vs. delivered quantities, delivery dates, on-time status)
↓
Procurement is closed once every allocation reaches a terminal outcome
```

---

## 5. Functional Scope

### Included in MVP

**RFQ Management**

- Create/edit/cancel RFQs across the procurement lifecycle (see §4)
- RFQ header: RFQ number, title, description, response deadline, required delivery date
- RFQ line items: product name, quantity, unit, notes, optional product image
- Add custom products (free-form, no catalog dependency)
- Invite multiple suppliers
- View RFQ history

**Supplier Invitation Tracking**

- Per-supplier participation lifecycle: Invited, Viewed, Started, Submitted, Declined, Expired
- Retain supplier participation history and timestamps

**Quotation Management**

- Receive RFQ invitations via notification
- Quotation header: submitted date, valid until, lead time, general notes
- Quotation line items: available quantity, unit price, discount %, free units, availability status (fully available / partially available / unavailable), optional expiry date, item notes
- Revise quotations any time before procurement is finalized
- Partial availability support

**Quotation Comparison Workspace**

- Compare invited suppliers side-by-side
- Compare pricing across quotations
- Compare availability across quotations
- Compare lead times across quotations
- Compare expiry information across quotations
- Allocate per-supplier quantities per item, with live requested vs. allocated vs. remaining visibility
- Comparison tool only — no automated recommendations, scoring, or optimization; quantity allocation is a manual pharmacy decision

**Supplier Awarding (quantity-based allocations)**

- Award unit is an allocation = (RFQ item, supplier, awarded quantity, source quotation line)
- Single supplier award, multi-supplier award, partial-item award, and same-item quantity split across suppliers
- Allocation quantity ≤ supplier's quoted available quantity; sourced from the latest quotation version only
- Per-item award state: Unawarded, Partially Awarded, Fully Awarded (partial award is a valid end state)
- Over-award (Σ allocations > requested) blocked by default; allowed only with a captured reason
- Retain full award history, including superseded/re-issued allocations

**Procurement Outcome Tracking**

- Record per-allocation outcomes: awarded quantity, delivered quantity, expected delivery date, actual delivery date, delivered on time, outcome notes
- Per-allocation outcome statuses: Pending Delivery, Partially Delivered, Delivered, Closed
- Item-level and RFQ-level outcome rollups; RFQ closes once all allocations are terminal
- Short delivery (delivered < awarded) surfaces a re-allocatable remainder on the item

**Supplier Performance Metrics**

- Standardized business metrics maintained by the platform: price competitiveness, response rate, response time, fulfillment rate, on-time delivery rate
- Fulfillment rate and on-time delivery rate captured at allocation grain, aggregated per supplier; price competitiveness from awarded unit price per allocation
- Historical performance metrics retained per supplier
- Descriptive business indicators only — no scoring algorithms, weighting, rankings, recommendations, or optimization

**Organization & User Management**

- Multi-tenant isolation (pharmacy/supplier orgs)
- Role-based access control
- User creation/deactivation per org

**Subscription Management**

- Monthly/yearly plans
- Platform admin manages subscriptions

**Notifications**

- Organization-admin based: organization administrators receive procurement-related notifications (role-based routing out of scope)
- Channels: email and in-app
- Events: RFQ submitted, RFQ reminder, quotation submitted, quotation updated, supplier declined, procurement awarded, procurement closed

**Analytics**

- Supplier response rate, supplier response time, supplier fulfillment rate, supplier on-time delivery rate
- Award history, procurement outcome history
- Procurement history, supplier statistics (basic operational reports)

### Explicitly Excluded from MVP

- E-commerce/marketplace features
- Supplier product catalogs
- AI/predictive purchasing
- ERP/accounting integrations
- Mobile apps
- Barcode/scanner integration
- Real-time chat
- Payment settlement workflows
- Inventory sync
- Advanced BI/forecasting
- Automated procurement execution
- Automated optimization, scenario generation, or supplier recommendations
- Usage-based billing
- Multilingual support

---

## 6. Key Functional Requirements

### RFQ

- **FR-P01:** Create RFQ with header (RFQ number, title, description, response deadline, required delivery date) and line items (product name, quantity, unit, notes, optional product image)
- **FR-P02:** Invite selected suppliers → notifications sent
- **FR-P03:** Edit/cancel RFQ before suppliers are awarded
- **FR-P04:** Close procurement after all award allocations reach a terminal outcome (Delivered or Closed). Closing while allocations remain Pending or Partially Delivered is blocked, except via an explicit "force close with outcome notes" action

### Supplier Invitation

- **FR-SI01:** Track each invited supplier's participation status: Invited, Viewed, Started, Submitted, Declined, Expired
- **FR-SI02:** Retain supplier participation history and timestamps

### Quotation

- **FR-Q01:** Supplier receives notification, views RFQ details
- **FR-Q02:** Submit quotation header (submitted date, valid until, lead time, general notes) and line items (available quantity, unit price, discount %, free units, availability status, optional expiry date, item notes)
- **FR-Q03:** Revise quotation any time before procurement is finalized
- **FR-Q04:** Support partial availability (available qty < requested qty) via availability status

### Quotation Comparison

- **FR-C01:** Compare quotations from invited suppliers side-by-side
- **FR-C02:** Compare pricing, availability, lead time, and expiry information across suppliers
- **FR-C03:** Comparison is a decision-support tool only — no automated recommendations, scoring, or optimization; quantity allocation across suppliers is a manual pharmacy decision
- **FR-C04:** From the comparison workspace the pharmacy can allocate per-supplier quantities for each item, with live visibility of requested vs. total-allocated vs. remaining quantity and each supplier's available quantity

### Supplier Awarding

- **FR-AW01:** Award each RFQ item by allocating its requested quantity across one or more suppliers. A single award action may produce multiple allocations spanning items and suppliers. The award unit is an allocation = (RFQ item, supplier, awarded quantity, source quotation line)
- **FR-AW02:** Retain full award history, including superseded and re-issued allocations; allocations are never hard-deleted
- **FR-AW03:** An allocation's quantity must not exceed the supplier's quoted available quantity for that item, and may only be sourced from the supplier's latest quotation version
- **FR-AW04:** The sum of allocated quantities per item must not exceed the requested quantity. Over-award is blocked by default; allowed only with an explicit captured reason
- **FR-AW05:** Each RFQ item carries a derived award state: Unawarded, Partially Awarded, Fully Awarded. Partial award is a valid end state, including when total market availability is below the requested quantity

### Procurement Outcome

- **FR-OC01:** Record procurement outcome per allocation: awarded quantity, delivered quantity, expected delivery date, actual delivery date, delivered-on-time flag, outcome notes. Allocations on the same item may differ in dates, quantities, and statuses
- **FR-OC02:** Track outcome status per allocation: Pending Delivery, Partially Delivered, Delivered, Closed
- **FR-OC03:** Derive item-level and RFQ-level outcome rollups; the RFQ rollup drives closure
- **FR-OC04:** Delivered-on-time is evaluated per allocation against its own expected delivery date
- **FR-OC05:** When delivered quantity is less than awarded quantity, record the shortfall as a re-allocatable remainder on the item; the pharmacy chooses to re-award or close short

### Supplier Performance Metrics

- **FR-PM01:** Maintain standardized business metrics per supplier. Fulfillment rate and on-time delivery rate are captured at allocation grain (delivered vs. awarded quantity, and actual vs. expected date, per allocation) and aggregated per supplier; response rate and response time remain at participation grain; price competitiveness is captured from the awarded unit price per allocation (locked at award time)
- **FR-PM02:** Metrics are descriptive business indicators only — no scoring, weighting, ranking, or recommendation logic

### Admin

- **FR-A01:** Create/suspend organizations
- **FR-A02:** Manage subscriptions
- **FR-A03:** View platform analytics
- **FR-A04:** Access audit logs

---

## 7. Permissions Matrix (Summary)

Action  |  Platform Admin  |  Pharmacy Owner  |  Pharmacy Staff  |  Supplier Owner  |  Supplier Staff

Manage organizations  |  ✓  |  ✗  |  ✗  |  ✗  |  ✗

Manage own org  |  ✗  |  ✓  |  ✗  |  ✓  |  ✗

Create procurement request  |  ✗  |  ✓  |  ✓  |  ✗  |  ✗

Finalize procurement  |  ✗  |  ✓  |  ✓ (if authorized)  |  ✗  |  ✗

Submit quotation  |  ✗  |  ✗  |  ✗  |  ✓  |  ✓

View quotation comparison  |  ✗  |  ✓  |  ✓  |  ✗  |  ✗

Award supplier(s)  |  ✗  |  ✓  |  ✓ (if authorized)  |  ✗  |  ✗

Record procurement outcome  |  ✗  |  ✓  |  ✓  |  ✗  |  ✗

View platform analytics  |  ✓  |  ✗  |  ✗  |  ✗  |  ✗

> Note: "Award supplier(s)" is interpreted as create/modify **award allocations**, and "Record procurement outcome" as record delivery **against an allocation**. No new roles are introduced — existing Pharmacy Owner / authorized Pharmacy Staff permissions apply at allocation grain.

---

## 8. Edge Cases (Key Examples)

- **Duplicate submission:** System ignores clicks within 5 seconds of first submission
- **No quotations received:** System sends reminder after 7 days
- **Insufficient quotations for comparison:** Side-by-side comparison requires 2+ quotations, displays a notice if fewer
- **Edit after finalization:** System prevents edits, displays "Cannot edit finalized request"
- **Session expiry mid-workflow:** System saves form data to local storage, restores after re-login
- **Email delivery failure:** System retries 3x, falls back to in-app notification, logs failure
- **Subscription payment failure:** System retries 3x over 7 days, suspends org if all fail, 7-day grace period
- **Market under-supply:** total available quantity across all suppliers < requested → item is partially awarded and may close short (supported outcome, not an error)
- **Award exceeds quoted availability:** allocating more than a supplier's quoted available quantity is blocked
- **Over-allocation beyond requested:** Σ allocations > requested is blocked by default; allowed only with a captured reason (FR-AW04)
- **Quotation revised after partial award:** awarded lines are locked; revisions apply only to the un-awarded remainder
- **Supplier defaults/declines after award:** the allocation's quantity returns to the item's re-allocatable remainder
- **Short delivery:** delivered < awarded surfaces a re-allocatable remainder; pharmacy re-awards or closes short (FR-OC05)
- **Heterogeneous allocation outcomes on one item:** item and RFQ rollups must handle mixed Delivered/Pending/Failed states
- **Free units under partial award:** free-unit entitlement prorates to the awarded quantity

---

## 9. Non-Functional Requirements

**Performance**

- Page load: <2s
- API response: <500ms (standard), <5s (quotation comparison)
- Concurrent users: 500 without degradation

**Availability**

- 99.5% uptime (excluding maintenance)
- Daily backups, 30-day retention
- RTO: 4 hours, RPO: 24 hours

**Security**

- Bcrypt password hashing (12 rounds)
- JWT sessions (24h expiration)
- TLS 1.3 for data in transit
- AES-256 for data at rest
- Strict tenant isolation
- Rate limiting: 100 req/min per user

**Scalability**

- Support 1,000 orgs, 10,000 users within 12 months
- Handle 100,000 requests, 500,000 quotations

**Compliance**

- GDPR-ready (data export/deletion on request)
- Audit logs: 2-year retention, append-only
- All critical operations logged (user mgmt, procurement finalization, subscription changes)

---

## 10. Success Metrics

1. **Procurement cycle time:** <48 hours (creation to finalization)
2. **Supplier response rate:** 75% within 48 hours
3. **Cost savings:** 8-12% average via systematic quotation comparison
4. **Platform adoption:** 100 pharmacy + 200 supplier orgs within 6 months
5. **Comparison usage:** 80% of pharmacies use the quotation comparison workspace before awarding
6. **Quotation participation:** 3+ suppliers per request average
7. **System uptime:** 99.5%
8. **User satisfaction:** NPS 40+ within 6 months

---

## 11. Future Considerations (Post-MVP)

- AI predictive purchasing (requires 6-12 months historical data)
- Automated optimization and supplier recommendations (scenario generation, best-supplier-per-product, savings analysis)
- ERP integrations (pending partner agreements)
- Mobile apps (validate web workflows first)
- Supplier product catalogs (validate RFQ model first)
- Payment settlement (requires PCI-DSS compliance)
- Advanced analytics/forecasting
- Multilingual support (French localization)
- Automated procurement for recurring orders
- Multi-location pharmacy management

---

## 12. Integrations

**MVP:** None. Self-contained platform.

**Post-MVP:** Payment gateway (Stripe/Razorpay), Email service (SendGrid/SES), SMS (Twilio), ERP systems, accounting systems