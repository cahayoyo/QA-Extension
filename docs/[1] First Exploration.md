# First Exploration - Linkreator.id

Date: 13 November 2026
Target: https://linkreator.id
Purpose: map the product before designing a QA extension for Brave/Chrome.
Method: HTTP headers, public page fetches, `_buildManifest.js`, `_app` JS chunk, route probing.

---

## 1. Summary

Linkreator is a website builder and online store platform for Indonesian sellers. Sellers can create landing pages, creator links (link-in-bio), and sell several product types. Buyers open a store through a subdomain.

Main impressions for QA:

- Large application: 100+ routes covering marketing, seller dashboard, admin, and public storefront.
- Almost every dashboard page requires login (307 redirect to `/auth`).
- `data-testid` is very sparse, so automation/selectors cannot rely on it.
- The auth token is stored in `localStorage`, not an httpOnly cookie.
- Staging and source maps are publicly reachable.

---

## 2. Stack and infrastructure

| Item | Finding |
|---|---|
| Framework | Next.js Pages Router (`_next/static`, `__NEXT_DATA__`, buildId) |
| Production build ID | `54-VAVDjQL8ls-NH4rkp-` |
| Styling | Tailwind CSS (utility classes) |
| Hosting | Cloudflare (`server: cloudflare`, `CF-RAY ...-SIN`) |
| Assets | DigitalOcean Spaces `linkreator-production.sgp1.digitaloceanspaces.com` |
| API | `https://api-sebari.linkreator.id` (production) and `https://api-sebari.staging.linkreator.id` (staging), plus same-origin `/api` on the page host |
| Payment | Durianpay (`js.durianpay.id`) |
| Error monitoring | Honeybadger (`js.honeybadger.io`) |
| Admin | Protected by Cloudflare Access (`komunitasmea.cloudflareaccess.com`) |
| Blog | `blog.linkreator.id` (separate) |

### Environments

| Host | Status | Notes |
|---|---|---|
| `linkreator.id` | 200 | Production |
| `staging.linkreator.id` | 200 | Different build ID: `fuCfOaTLdc09oHDr4MgEO` |
| `dev.linkreator.id` | 404 | Not found |
| `api.linkreator.id` | 404 | API is not on this host |
| `app.linkreator.id` | 404 | Not found |

`/robots.txt` and `/sitemap.xml` return the 404 page instead of a configuration file.

The 404 page loads assets from `bucket-storybook.smarketing.id`. This suggests the error page comes from a different deployment/application. It needs confirmation from the team; it is not a bug that can be proven from the outside.

---

## 3. Authentication

- Page: `/auth` with two tabs, Sign in and Sign up.
- Sign-in fields: `email`, `password`.
- Sign-up fields: `name`, `email`, `phone`, `password`.
- There is a "Masuk dengan Akun MEA" (Sign in with MEA Account) button, likely internal SSO.
- OTP/2FA flows exist in the API: `/auth/request-otp`, `/auth/verify-otp`, `/login/2fa/send-otp`, `/login/2fa/verify`, `/2fa/enable`, `/2fa/disable`.
- Password reset: `/reset-password`.
- Authentication uses cookies (`withCredentials: true`). The signed-in profile is fetched from `/api/user/profile`.
- Cart data is stored in `localStorage`.
- Dashboard routes accessed without a session redirect to `/auth`.

QA implication: switching accounts requires replacing cookies (needs the `cookies` permission), not just swapping `localStorage` values.

---

## 4. Route map

Taken from the production `_buildManifest.js`, not guessed.

### 4.1 Marketing and public pages

- `/`
- `/features/product/digital`
- `/features/product/physical`
- `/features/product/event`
- `/features/product/course`
- `/features/product/appointment`
- `/features/product/donation`
- `/features/website/link-bio`
- `/features/affiliate-program`
- `/features/link-payment/instant-payment`
- `/terms-and-condition`
- `/privacy`
- `/certificate-verification`
- `/contact`
- `/maintenance`
- `/reset-password`
- `/auth`

### 4.2 Public storefront (buyer)

URLs use the seller subdomain:

- `/[subdomain]`
- `/[subdomain]/product/[type]/[id]`
- `/[subdomain]/transaction/checkout-product`
- `/[subdomain]/transaction/thankyou`

### 4.3 Seller dashboard

Onboarding and account:

- `/dashboard`
- `/onboarding`, `/onboarding/personal`, `/onboarding/seller`, `/onboarding/affiliate`, `/onboarding/hub`, `/onboarding/completed`
- `/profile`, `/account`, `/sub-account`, `/device`, `/device/add`, `/notifications`

Website and content:

- `/landing-page`, `/landing-page/data`, `/landing-page/preview`
- `/creator-link`, `/creator-link/data`, `/creator-link/preview`
- `/domain`
- `/pixel-tracking`
- `/form-contact`, `/form-contact/[id]`, `/form-contact/preview`, `/form/[url]`
- `/label-contact`
- `/cs-ai-pro`
- `/online-course`, `/online-course/participant`
- `/event/participant`, `/event/ticket`
- `/appointment/participant`
- `/group-chat`, `/group-chat/[id]`

Products and transactions:

- `/product-catalog`, `/product-catalog/[id]`
- `/product-review`, `/review`
- `/orders`
- `/shipments`, `/shipment-tracking`
- `/checkout`, `/checkout-token`
- `/instant-payment`, `/instant-payment/thankyou`
- `/direct-transaction`
- `/coupon`, `/promotions`
- `/affiliate-product-catalog`

Finance and packages:

- `/wallet`
- `/transactions-statistics`, `/statistics`
- `/transaction-setting`
- `/my-package`, `/choose-package`
- `/launchpad`
- `/release-update`, `/release-update/[id]`

Tutorials:

- `/tutorial`, `/tutorial/creator-link`, `/tutorial/custom-domain`, `/tutorial/domain`, `/tutorial/landing-page`, `/tutorial/pixel-tag-manager`, `/tutorial/statistic`

### 4.4 Admin

- `/admin/login`
- `/admin/dashboard`
- `/admin/users`
- `/admin/packages`
- `/admin/coupon`, `/admin/coupon-token`, `/admin/token`
- `/admin/banner`, `/admin/notification`, `/admin/release-update`
- `/admin/manages`
- `/admin/duplication`
- `/admin/monthly-report`
- `/admin/order-cancellation`
- `/admin/request-verified-seller`
- `/admin/transaction-fee-withdrawal`, `/admin/transaction-instant-payment`, `/admin/transaction-package`, `/admin/transaction-seller`, `/admin/transaction-token`
- `/admin/transactions-statistics`, `/admin/web-statistics`
- `/admin/withdrawal-maintenance-schedule`

Note: `/admin/login` returns 302 to Cloudflare Access, so admin cannot be tested without access permission.

---

## 5. Product scope

Based on the landing page, feature pages, and routes:

- Drag-and-drop landing page builder.
- Creator link / link-in-bio.
- Product types: digital, physical, event, online course, appointment, donation, WhatsApp group.
- Instant payment links and a public API for checkout.
- Affiliate and referral programs.
- Coupons and promotions.
- Contact forms and contact management.
- CRM and CS AI.
- Pixel tracking and analytics.
- Email and WhatsApp notifications.
- Wallet and instant withdrawals.
- Team and role management.
- Custom domains.
- Shipping and tracking.
- Paid packages: Starter, Pro, Corporate.
- Payment methods: QRIS, virtual accounts, credit cards, e-wallets, retail outlets, paylater.

---

## 6. Critical flows to test

1. Register an account, verify OTP, complete onboarding, choose a package.
2. Create a landing page or creator link, publish it, open `/[subdomain]`.
3. Create each product type, check out as a buyer, pay, check the thank-you page and product access.
4. Wallet: incoming balance, mutations, withdrawal, transaction status.
5. Affiliate: catalog, affiliate link, commission.
6. Admin: seller verification, transactions, withdrawals.
7. Settings: custom domain, pixel, notifications, team and roles.

All seller flows need an account. Buyer flows need a published store.

---

## 7. Findings relevant to the QA extension

1. Sparse `data-testid`. The home page only has `component-button` (4 instances). The auth page has 2. The extension cannot rely on test ids.
2. Auth uses cookies, not `localStorage`. A test-account switcher needs the `cookies` permission and careful handling.
3. API host differs from the page host. The extension can show failed API requests without opening DevTools.
4. Staging has a different build ID. The extension should show an environment badge and build ID so bug reports do not target the wrong environment.
5. Production source maps are publicly reachable. Example: `/_next/static/chunks/pages/index-652ab657462c9c40.js.map` returns 200. This helps debugging but also exposes internal information.
6. Staging is publicly reachable. Confirm whether this is intentional.
7. The 404 page loads assets from the storybook domain. Verify with the team.

---

## 8. Extension scope options

Ordered from the smallest and fastest to become useful.

### Option 1 - QA Capture Panel

One button to save:

- URL, environment, build ID.
- The signed-in account/role.
- Console errors.
- Failed API requests.
- Annotated screenshot.
- A bug report generated in Markdown.

No backend. Usable daily within days.

### Option 2 - Test Data and Session Switcher

- Auto-fill forms with Indonesian dummy data.
- Store several test accounts.
- Switch between seller, buyer, and affiliate roles with one click.
- Reset onboarding flags.

### Option 3 - Test Case Checklist and Runner

- Per-feature checklist.
- Step recording.
- Simple assertions.

Only worth building after options 1 and 2 prove useful.

---

## 9. Open questions

1. Bug report format and destination: spreadsheet, Jira, or chat?
2. How many test accounts/roles are used daily, and is there a payment sandbox account?
3. Does the same QA also test admin?
4. Is staging supposed to be publicly reachable?
5. Are production source maps intentionally public?

---

## 10. Next steps

1. Confirm the most time-consuming daily pain point.
2. Choose the extension scope.
3. Define the MV3 project structure (manifest, content script, panel, storage).
4. Build the minimum version and test it in Chrome and Brave with load unpacked.
