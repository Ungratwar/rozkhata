# RozKhata 6.0 | Angular Edition · Express boilerplate edition

## 1. Scope

Two independently deployable Angular applications share one Express and MongoDB API. The app serves customers, vendors and sales staff. The web console serves Super Admin. Each package includes this guide. The complete ZIP contains all four directories. Start with section 9 to run locally.

## 2. Architecture

The refactored v6 clients retain Angular 22.3.4 standalone components, Angular Material, strict TypeScript, RxJS, Reactive Forms, signals and lazy routes. Node 24 was used for verification. The backend retains its native MongoDB driver and existing access-key endpoints. The versioned URLs also work. The server uses Socket.IO for immediate delivery signals. The vendor screen checks periodically when disconnected. Clients can also refresh manually. No device push service is configured.

## 3. Request flow

User action → typed reactive form → API service → loading, error and authentication interceptors → Express route → server-side identity, role, licence and ownership checks → MongoDB → component signals → template. A new requirement publishes a change signal to the authenticated vendor room. A delivery sends a change signal to the linked customer. Clients reload the actual data using authorized API requests.

## 4. Source files

Complete files are included in the directories, with exact relative paths listed in FILES.txt. Each client can be installed independently. Equivalent core files are shipped in both so there is no private shared dependency.

| Path inside each client | Purpose |
| --- | --- |
| src/main.ts | Standalone bootstrap and providers |
| src/app/app.routes.ts | Lazy routes and guard registration |
| src/app/core/models/api.ts | Re-exports common domain types from core/models/*.model.ts |
| src/app/core/services/api.service.ts and feature-api.ts | Shared calls and typed feature API base |
| src/app/core/services/auth.service.ts | Login, single refresh queue, session profile and logout |
| src/app/core/services/events.service.ts | Socket connection and cleanup |
| src/app/core/interceptors/*.interceptor.ts | Loading, bearer header, single retry and friendly errors |
| src/app/core/guards/*.guard.ts | Authentication, guest and role routing |
| src/app/shared | Fields, formatters, labels and shared page actions |
| src/app/layout/root.ts, root.html, root.scss | Navigation, language, renewal timer and live connection |
| src/app/features/access and registration | Sign-in, optional email, password recovery and onboarding |
| src/app/features/customer, vendor and billing | App-only plans, extras, sales, catalogues, delivery and subscriptions |
| src/app/features/admin | Web-only directory, staff, pricing, sales attribution, verification and export |
| src/environments | API origin and client identity |
| src/styles.scss | Responsive #0066BC theme |

Each feature directory contains the component, external template and stylesheet. Feature-specific .model.ts, .service.ts and .routes.ts files keep request types, HTTP access and navigation separate. See BOILERPLATE.md for extension instructions. See the backend's src/routes/v1, src/controllers, src/services, src/models, src/validations and src/index.js. JWT signing, bcrypt hashing, rate limiting, email transport and Socket.IO add jsonwebtoken, bcryptjs, express-rate-limit, nodemailer and socket.io. Angular Material provides buttons, progress and snackbars. Capacitor supplies the native wrappers. Jest provides test execution.

## 5. API mapping

Use JSON and Authorization Bearer with the access JWT on protected routes. All paths below are relative to /v1. Browser clients use integer minor units for money. Legacy route aliases remain available. The full delivery schemas and Postman examples are in RozKhata-Backend/src/docs. See the feature models, shared domain models and backend validators for field names.

| Method and path | Access and request | Result |
| --- | --- | --- |
| POST auth/login | Public, key or email and password | accessToken, refreshToken and expiresIn |
| POST auth/refresh or auth/logout | refreshToken | New pair or ok |
| POST auth/link and auth/confirm | Signed in, email followed by code and password | ok |
| POST auth/forgot and auth/reset | Public, email followed by code and password | ok |
| POST auth/change | Signed in, current and password | ok, sign in again |
| GET session | Signed in | Role-specific profile |
| GET session?list=vendors&page=1&limit=10 | Admin, optional q, filter and sort. Lists include subscriptions, payments, sales-team and proofs | results, page, limit, totalPages, totalResults |
| POST customer | Public, name and phone | Private key in token |
| POST join or register | Direct public signup or sales/admin, name, phone, kind, shop, currency and months | id and activation token |
| POST claim | Activation token as Bearer and empty object | Permanent private sign-in key |
| POST staff or staff-status | Admin, name and phone or id and active | Staff id and key or ok |
| POST provision | Admin, id and months for an existing unprovisioned vendor | Activation details |
| GET shop | Vendor | Items and accounts |
| POST account, approve, product or sale | Vendor, Person, link id and code, Product or account, sku, qty, type and unique request | ok |
| POST requirements | Customer, approved account, revision, action and action fields | ok |
| GET inbox | Vendor, optional day in India time | Date, settings and delivery rows |
| POST delivery | Vendor, toggle or revision-checked action | ok |
| POST pricing | Admin, version, currency, amounts and offers | New version |
| POST upi-settings | Admin, name and upi | Payee |
| POST quote | Vendor or admin, months, code and optional checkout or admin-selected vendor id | Server amount and discount, optionally QR and UPI link |
| POST proof | Vendor, plan, code, quoted amount and payee, date, ref and screenshot | Verification status |
| POST proof-image and proof-review | Admin, proof id, rejection reason or independent bank data | Screenshot or status |
| POST confirm | Admin, vendor id, months, quoted amount, code, pricing version and verified reference | Payment receipt |

400 covers input errors, 401 triggers one refresh for protected requests, 402 enforces payment access, 403 rejects unauthorized actions, 404 denotes unavailable records, 409 requires refreshing stale or duplicate data, 413 restricts uploads, 429 limits requests and 5xx displays a service error. Prices and delivery totals sent for compatibility are cross-checked on the server. The signed bank integration remains at /bank-credit.

## 6. Routing and access

- /login and /register support onboarding. Public customer and vendor registration is on the app. Admin and sales can onboard vendors.
- /sales shows the assigned ID and vendors. /customer shows the linked accounts. /vendor covers sales, catalogue, customer linking and incoming deliveries. /billing covers plans and payment history. An unpaid vendor or one beyond the three-day grace period is redirected to billing.
- /admin/overview, /admin/vendors, /admin/sales-team, /admin/subscriptions, /admin/payments, /admin/SaaS-pricing and /admin/UPI-payments use the Super Admin guard.
- /security enables email credentials and password changes. Connect SMTP before using this optional feature.

## 7. Security and storage

Access JWTs last 10 minutes. Refresh tokens rotate against a seven-day database session. Tokens stay in memory, so reloading the page requires sign-in. Logout revokes the session. Existing private keys remain valid independent credentials, even after email password changes. No OTP is required. Link customers using mobile number and their private account link code. Server-side checks determine roles, ownership and payment access. Protect legacy keys, including the shared Super Admin key.

The 20 collections include auditEvents, authSessions, emailProfiles and emailActions. Expiring session and action documents have TTL indexes. Email credentials use bcrypt hashes. Configure SMTP_URL and MAIL_FROM on the server only. Email linking and recovery use private single-use tokens, valid for 15 minutes. The UI never requests an SMS code. Keep secrets out of Angular and generated builds.

UPI proof requires an independent verified bank credit or manual verification. The app accepts PNG or JPEG up to 3 MiB. Configure TESSERACT_PATH if required. Production requires a signed bank feed using BANK_WEBHOOK_SECRET for automated confirmation. See BOILERPLATE.md. No live banking integration or Razorpay dependency is included.

## 8. Verification

Run npm test in each Angular client. In the backend use an isolated MongoDB instance. Run npm test for unit and integration suites with a local test database and no live credentials. The email test substitutes an in-memory mail transport. OCR uses Tesseract English and DejaVu Sans. For ledger fixtures use npm run demo once on an empty rozkhata_demo database followed by npm run test:ledger. Never load sample archives into production.

Manual acceptance sequence

1. Sign in to the web console using ADMIN_KEY. Configure UPI, set each term price and create a sales representative. Copy private keys when first issued.
2. Sign in as that representative on the app and onboard one milk vendor. Claim the activation code, save the sign-in key, and confirm access is limited until payment verification.
3. Use a test subscription on a staging database. Add a milk product and customer. Register the customer with the same mobile number and approve their link code.
4. Book a month with one daily pack. Add two extras for one date. Confirm two separate rows on the selected day and one regular pack the next day. Pause and resume. Mark the extra as credit and confirm only the two extra units appear in the balance. Retry to verify duplicate protection.
5. Repeat for newspapers and weekday prices. Water supports monthly scheduling. For tea, enable delivery, accept an order and record cash or credit. Verify access after expiry, during grace and after renewal.

## 9. Installation and deployment

Use a compatible Node.js 24 release, npm, MongoDB 7 and Tesseract 5. Use Bash from the extracted complete project root. Before upgrading an existing v6 database, back up the database, rehearse on a copy and run npm run init with collection creation and collMod permissions. The command adds collections and indexes without dropping existing accounts. Startup checks for auditEvents. Restart the service after initialization. No separate database import is required.

Backend for local development

    cd RozKhata-Backend
    npm ci
    export MONGODB_URI=mongodb://127.0.0.1:27017
    export ADMIN_KEY="$(node -p "require('crypto').randomBytes(32).toString('hex')")"
    export JWT_SECRET="$(node -p "require('crypto').randomBytes(48).toString('hex')")"
    export PLANS='{"1":{"amount":9900},"3":{"amount":27900},"6":{"amount":54900},"12":{"amount":99900}}'
    npm run init
    npm start

These are example plan amounts in paise. Set persistent secrets through the server secret manager before deployment. For local sign-in retrieve ADMIN_KEY privately from the launching shell. Do not regenerate it on restart. The local health endpoint is http://127.0.0.1:3030/health.

App in a second terminal

    cd RozKhata-App
    npm ci
    npm test
    npm start

Web console in a third terminal

    cd RozKhata-Web-Admin
    npm ci
    npm test
    npm start

Use http://127.0.0.1:8080 and http://127.0.0.1:8081. In each Angular directory build with the following command.

    npx ng build --configuration production

Deploy each dist/rozkhata/browser directory to a different origin. Production defaults to same-origin /v1. Set NODE_ENV=production, JWT_SECRET, FRONTEND_ORIGINS with exact comma-separated HTTPS origins, and LOCAL_PROXY=1 only if the local reverse proxy controls forwarded headers. Configure both Nginx examples with your real domain names, paths and certificates. Run nginx -t before reloading. The examples assume one API instance. Horizontal scaling needs a shared Socket.IO adapter and shared rate limits.

Native projects are in RozKhata-App/android and RozKhata-App/ios. The bundled browser build uses relative API paths. In a separate working copy configure the reachable HTTPS API origin first. Run from RozKhata-App after npm ci.

    read -r -p "HTTPS API origin: " RK_NATIVE_ORIGIN
    node configure-mobile.cjs "$RK_NATIVE_ORIGIN"
    npm run sync
    npx cap open android

Use npx cap open ios on a Mac with Xcode. Sync regenerates native web assets and local dependency links. Allow the actual Capacitor origins on the server, normally https://localhost on Android and capacitor://localhost on iOS. Confirm the application identifier in.rozkhata.mobile, configure signing, and test on real devices. Android requires the SDK specified in android/variables.gradle. Browser builds should keep their original same-origin environment.

## 10. Release checklist and limits

See verification.txt for executed checks. The Angular compiler validates templates, imports and typed forms. Jest covers services, guards, token refresh, form boundaries, lists, pricing and quotes. This edition reruns frontend compilation and Jest tests. Browser checks from the previous edition were not repeated. Remaining release work includes native builds and signing, real-device tests, production hosting, SMTP and bank configuration. Some text remains English. The subscription history can be printed. There is no new tax-invoice generator. Admin list queries page results on the server, but the original session profile still returns account lists. Review large-volume pagination and retention, per-admin credentials, managed backups, screenshot access, OCR isolation, rate limits, monitoring and key rotation before public rollout.
