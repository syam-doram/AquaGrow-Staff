# KAKATIYA AQUA NEEDS — Phase 4 Staff Portal Billing Redesign & Integration Report

**Target Database:** `aquagrow_staging` (`aquagrow_staging_user` isolated)  
**Backend Branch:** `feat/shop-erp-phase4-staff` (`https://github.com/syam-doram/aquagrow-core-api.git`, branched from `feat/shop-erp-phase3b`)  
**Staff Portal Branch:** `feat/shop-erp-phase4-staff` (`https://github.com/syam-doram/AquaGrow-Staff.git`, branched from `main`)  
**Production Protection:** Neither `main` nor production database/hosting were modified; real WhatsApp API credentials remain unset in staging (`WHATSAPP_API_TOKEN` absent).

---

## 1. Root-Cause Diagnosis & Legacy API Cleanup

Previous Staff Portal pages called legacy routes that targeted the mobile `users` collection and deprecated invoice/collection endpoints, causing `"Shop farmer not found or inactive"` and `404` failures:

- Replaced `/farmers` (`users`) with canonical `/shop/farmers` (`shopfarmers`) across all Staff pages.
- Replaced `/invoices` and `/sales/invoices` with canonical `/shop/sales`, `/shop/sales/:id/payments`, `/shop/sales/:id/print`, and `/shop/farmers/:id/purchases`.
- Replaced `/farmers/:id/collect-credit` and `/farmers/:id/collections` with `/shop/farmers/:id/payments` and `/shop/farmers/:id/ledger`.
- Replaced `/cultures/:id/sales` with `/shop/cultures/:id/summary`.
- Added static guard tests in `tests/billingHelpers.test.ts` and `tests/apiConfig.test.ts` verifying zero active legacy `/farmers`, `/invoices`, `/sales/invoices` calls and zero production host fallbacks.

---

## 2. Backend Phase 4 Additive Enhancements (`aquagrow-core-api`)

| File | Summary of Changes |
| :--- | :--- |
| `server/db.ts` | Added `allowLooseSale` (default `false`) on `ProductSchema`; added `customerCategory`, `walkInCustomer.address`, `walkInCustomer.whatsappOptIn`, and `whatsappOptIn` on `InvoiceSchema`. |
| `server/models/shopFarmer.ts` | Added `customerCategory` (`shop_farmer \| cash_customer`) and `whatsappOptIn`. |
| `server/models/whatsapp.ts` | Added `RetryHistorySchema`, `invoiceNumber`, `pdfIncluded`, `usageInstructionsIncluded`, `retryHistory`, and `autoIndex: false` on WhatsApp schemas. |
| `server/services/farmerCreditService.ts` | Exported `evaluateAgreementStatus()` and enforced optional `requireAgreement` verification in `validateFarmerCreditEligibility()`. |
| `server/utils/serializer.ts` | Preserved `allowLooseSale` on serialized products and exposed non-confidential `availableCreditPaise`, `availableCredit`, and `agreementStatusSummary` for authorized staff (`billing_staff`). Confidential costs/margins remain redacted. |
| `server/routes/shopFarmers.ts` | Supported `customerCategory`/`whatsappOptIn` on `POST /shop/farmers` (`409 existingFarmer`), added `GET /shop/farmers/:id/credit-eligibility` (limit, outstanding, available credit, agreement status, active cultures, `canBillCredit`, `reasons`). |
| `server/services/inventoryService.ts` | `deductStockFEFO()` raises `409 EXPIRED_BATCH_STOCK` when remaining batches are expired. |
| `server/services/billingService.ts` | Enforced fractional quantity check against `allowLooseSale` (`422 FRACTIONAL_QUANTITY_NOT_ALLOWED`), strict credit/agreement/culture gating for `billingMode: 'credit'`, full upfront payment requirement for `billingMode: 'cash'`, and default full payment resolution for `Cash`/`UPI`/`Bank` when `amount` is omitted. |
| `server/routes/products.ts` | Computed non-expired `sellableStockQuantity`, `expiredStockQuantity`, and `nearestExpiryDate` per product; supported `allowLooseSale` on product create/update. |
| `server/services/whatsappService.ts` & `server/routes/whatsapp.ts` | Added `sendInvoiceById()`, `retryInvoiceMessage()`, `getInvoiceDeliveryHistory()`, `buildInvoiceShareText()` (includes approved `usageInstructions`, PDF link, and `wa.me` fallback), non-blocking failure logging with `retryHistory`, and `POST /prepare/invoice/:id` (`messageText` / `waMeUrl`). |
| `server/routes/sales.ts` | Added IST date range (`from`/`to`), `paymentMode`, `customerCategory`, search (`q`), and `farmerSummary`/`cultureSummary` enrichment on `GET /shop/sales`; auto-triggers non-blocking WhatsApp dispatch on `POST /shop/sales` when `whatsappOptIn: true`. |
| `server/test/phase4_staff_billing.test.ts` | Added Phase 4 HTTP integration tests covering Cash (new/walk-in/credit-farmer zero-debt), Credit (approved/unapproved/over-limit/agreement/no-pond), loose vs sealed fractional rules, expired FEFO stock rejection, idempotency replay, WhatsApp failure/retry without sale reversal, `usageInstructions`, and confidentiality redaction. |

---

## 3. Staff Portal UI & Workflow Redesign (`aquagrow-staff`)

| Area | Files Updated / Added |
| :--- | :--- |
| Separate Billing Routes & Selection | `src/App.tsx`, `src/pages/BillingTypeSelect.tsx`, `src/pages/InvoiceCreate.tsx` (`/invoice` redirects to `/invoice/select`; `/invoice/cash` and `/invoice/credit` routes added). |
| Cash Billing Counter Workflow | `src/pages/CashBillingPage.tsx`: New Customer (`POST /shop/farmers`), Existing Customer / Farmer search (including Credit Farmers without changing credit balance + inline Purchase History modal), Walk-in Customer (optional WhatsApp), Cash/UPI/Bank payments, idempotency keys. |
| Credit Billing (Appu) Workflow | `src/pages/CreditBillingPage.tsx`: Registered Shop Farmer search + `GET /shop/farmers/:id/credit-eligibility`, displays Limit/Outstanding/Available/Agreement Status/Active Culture (pond optional), blocks unapproved/ineligible/over-limit billing, supports Credit & Mixed upfront payments (`allocations`). |
| Shared Product Picker & Receipt Modal | `src/components/ProductSelectorCard.tsx` (stock/expired badges, loose vs whole enforcement, GST & integer paise preview, usage guide badge), `src/components/InvoiceReceiptModal.tsx` (Print/PDF Tax Invoice or Bill of Supply, KAKATIYA AQUA NEEDS branding, approved `usageInstructions`, Send/Retry WhatsApp, `retryHistory`, Copy & `wa.me` fallback), `src/utils/billingHelpers.ts`. |
| Multilingual EN/TE & Branding | `src/i18n/staffLabels.ts`, `src/components/Layout.tsx`, `src/pages/Login.tsx`, `src/pages/Dashboard.tsx`, `src/main.tsx`, `index.html`. |
| Sales History & Legacy Pages Migrated | `src/pages/SalesList.tsx` (`Cash`, `UPI`, `Bank`, `Credit`, `Mixed` filters, farmer/culture/IST date filters, PDF/WhatsApp modal, payment collection), `src/pages/ProductList.tsx`, `src/pages/FarmerRegister.tsx`, `src/pages/CultureCycle.tsx`, `src/pages/CreditCollection.tsx`, `src/pages/Payments.tsx`, `src/pages/HarvestDraft.tsx`, `src/pages/Statement.tsx`. |
| Frontend Unit Tests & TS Config | `tests/billingHelpers.test.ts`, `src/vite-env.d.ts`. |

---

## 4. Automated Test & Build Results (Re-run After Final Edits)

- **Backend (`aquagrow-core-api`):**
  - `npx tsc --noEmit`: **0 errors**
  - `npm test` (`node --import tsx --test test/*.test.ts`): **71 passed, 0 failed, 0 skipped**
- **Staff Portal (`aquagrow-staff`):**
  - `node --test tests/apiConfig.test.ts tests/billingHelpers.test.ts`: **8 passed, 0 failed**
  - TypeScript strict check across `src/**/*.{ts,tsx}`: **0 errors**
  - `npm run build` (`vite build`): **Succeeded** (`dist/index.html`, `dist/assets/index-BVnLpRbC.css`, `dist/assets/index-B7hTKpMd.js`, 0 credential matches in bundle)

---

## 5. Live Staging Playwright E2E Verification & Baseline Restore

- Executed isolated Playwright Chromium against local staging backend (`http://localhost:3005/api` -> `aquagrow_staging`) and Staff dev server (`http://localhost:5173`):
  - **7 / 7 scenarios passed**, **0 console errors**, **0 page errors**, **0 server 500s**:
    1. Login & Dashboard branding (`KAKATIYA AQUA NEEDS`)
    2. `/invoice` redirect to `/invoice/select` and separate sidebar entries (`/invoice/cash`, `/invoice/credit`)
    3. Cash Billing: New Customer (`FRM-2026-0001`), Loose Fractional (`1.5 L`), UPI UTR, Invoice Receipt + approved `usageInstructions`, WhatsApp failure without sale reversal, Retry History + `wa.me` fallback, and customer date-wise purchase history
    4. Cash Billing: Existing Credit Farmer (`FRM-P4-APPR`), expired product disabled, sealed-pack fractional (`1.5`) blocked while integer `1` Cash sale succeeds, and Walk-in Bank Transfer
    5. Credit Billing (`Appu`): Pending unapproved farmer (`FRM-P4-PEND`) rejected, Approved farmer's prior Cash sale leaves outstanding unchanged (`₹500.00`), over-limit (`₹2,000 > ₹1,500`) blocked, valid Credit sale (`₹200`, no pond required) increments outstanding (`₹700.00`)
    6. Sales History filters (`Cash`, `UPI`, `Bank`, `Credit`, `All`) and Products confidentiality verification
    7. Telugu (`te`) switcher and Mobile viewport (`390x844`) responsive check
- **Verified Screenshots Directory:** `C:/Users/syamk/.gemini/antigravity/brain/4d904b85-bfc1-4cf6-bb20-388ccc99a9bd/phase4-screenshots/` (`01-billing-select-desktop.png` through `09-mobile-cash-billing.png`)
- **Database Cleanup & Integrity Check (`aquagrow_staging`):**
  - Disposable Phase 4 fixtures and test invoices deleted by `_id` baseline diff (`diffs: {}`): `products: 15`, `shoproles: 13`, `shopfarmers: 3`, `shopculturecycles: 1`, `invoices: 0`, `whatsappmessages: 0`, `shopexpensecategories` seeded count `8`, `CPF-12` intact.
  - `scripts/migrate-phase3b-foundation.mjs --dry-run`: `0` missing collections, `0` missing indexes.

---

## 6. Staging Deployment Status & Next Steps (Owner Approval Required)

- **Git Status:** Changes remain uncommitted on local feature branches (`feat/shop-erp-phase4-staff` in both `aquagrow-core-api` and `aquagrow-staff`); `.env` files remain excluded by `.gitignore`, and `main` is untouched.
- **Hosted Staging URL Status:**
  - Local Render/Vercel CLIs (`render`, `vercel`, `gh`) are not installed/authenticated in this environment, and hosted staging `https://aquagrow-core-api-staging.onrender.com` currently still serves pre-Phase-3B routes (`/api/shop-erp/*` returns `404`).
  - Therefore, a live public Vercel Staff staging URL has **not** yet been deployed until approved pushes and Render + isolated Vercel staging project wiring are completed:
    1. Review and push `feat/shop-erp-phase4-staff` to `origin` (`aquagrow-core-api` and `AquaGrow-Staff`).
    2. Deploy `aquagrow-core-api` (`feat/shop-erp-phase4-staff`) to Render Staging (`aquagrow_staging`).
    3. Create an isolated Vercel **Staging** Staff project tracking `feat/shop-erp-phase4-staff` with `VITE_API_BASE_URL=https://aquagrow-core-api-staging.onrender.com/api` and `VITE_APP_ENV=staging` (keep production Staff project untouched).
