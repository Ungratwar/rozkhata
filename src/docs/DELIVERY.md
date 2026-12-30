# RozKhata 6 delivery implementation

## 1. Customer and vendor workflow

A linked customer opens a vendor card and selects Monthly requirement. Select a month, product, delivery weekdays, quantity per visit and address. Create a separate plan for each product and month. A current-month plan starts today. A future plan covers that calendar month. There is no automatic rollover.

Milk and publication customers can select One-day extra, choose any available item, enter just the additional quantity and set a date today or later. One regular packet and two extras on Sunday create two rows for three packets in total. Monday still has one packet. Extras can stand alone on an unscheduled date. Change or cancel an outstanding extra on the vendor card. A pause suppresses pending deliveries for its inclusive dates. Resume restores eligible pending deliveries from today. Already completed deliveries stay billed.

Tea vendors enable delivery in Delivery inbox. Customers can place and cancel new orders. Vendors can accept, decline or finish an accepted order. Open orders remain visible when new orders are disabled. New requests appear on the next inbox refresh, over Socket.IO with periodic fallback. The unread history survives closing the app. Customers use Refresh to see updated balances and order status.

## 2. Existing architecture

CommonJS, Express 5, the native MongoDB driver and the existing hashed access-key scheme remain in place. The delivery module uses Joi for strict action-specific validation. Helmet sets additional response headers and compression reduces inbox payload size. New clients use JWT sessions. Existing private access keys remain compatible. No external notification service or scheduler is required. A date query computes deliveries on demand.

## 3. Request flow

Browser → Express router → bearer authentication → role and subscription checks → Joi validation → controller → service → native driver model and collections → JSON response. The customer session retains existing fields and adds a delivery object on each approved vendor account.

## 4. Source map

All paths below are relative to RozKhata-Backend unless a sibling directory is shown. The accompanying files contain complete source and imports.

| Path | Responsibility |
| --- | --- |
| src/app.js | Mount protected v1 routes and API middleware |
| src/services/billing.service.js | Allow milk onboarding |
| src/services/catalogue.service.js and src/services/user.service.js | Validate pack sizes, include customer delivery information and protect delivery sale keys |
| src/routes/v1/delivery.route.js | Register three operations |
| src/middlewares/deliveryAuth.js | Resolve identity and enforce permissions |
| src/validations/delivery.validation.js | Export Joi schemas, route actions and request checks |
| src/controllers/delivery.controller.js | Adapt validated requests and return results |
| src/services/delivery.service.js | Schedule, pause, handle extras and tea orders, post completed sales and build inbox |
| src/models/delivery.model.js | Resolve account ownership, menu and settings, save by revision |
| src/utils/catchAsync.js | Forward asynchronous errors |
| src/models/index.js and database/setup.js | Validators, indexes, upgrade and fixtures |
| package.json and package-lock.json | Version, dependencies and delivery test |
| tests/integration/delivery.test.js and verification.txt | API scenarios and recorded checks |
| src/docs/export.js | Regenerate OpenAPI and Postman files from Joi descriptions with node src/docs/export.js |
| ../RozKhata-App/src/app/features | Customer, vendor, onboarding and subscription screens |
| ../RozKhata-Web-Admin/src/app/features | Admin screens and registration |
| ../RozKhata-MongoDB/database | Standalone setup, validators, collections and archives |

## 5. MongoDB migration

Back up first. Run npm run init against a staging copy, then the intended database. The shops validator adds milk. deliverySettings uses shop ID as primary key with enabled and updated. deliveryAccounts uses approved account ID as primary key, indexes shop and stores revision, read, plans, extras, away, orders, events and drops. See src/models/index.js for nested types. Existing records gain delivery state on first write. No sample imports are required.

A conditional single-document write reserves each delivery. An idempotent upsert writes an entries sale under a unique delivery request key. If interrupted between writes, the next vendor inbox or action retries posting. The customer balance can lag until recovery. This works on standalone MongoDB without a multi-document transaction. Monitor document growth, archive old periods and paginate history before high-volume rollout.

## 6. API integration

Exchange the private key through POST /v1/auth/login and use the access JWT as Bearer. Send Content-Type application/json for POST. All dates use India time and amounts use minor currency units. Import src/docs/openapi.json in Swagger tooling or src/docs/delivery.postman_collection.json in Postman. Set baseUrl and put the respective short-lived JWTs in customerKey and vendorKey privately. Replace sample dates, IDs, prices and revisions with current values.

- GET /session as customer provides vendors[].delivery with account, revision, items, plans, extras, away and orders.
- POST /v1/requirements as customer accepts plan, remove, extra, removeExtra, away, resume, order or cancel. Supply an existing id to edit a plan or extra.
- GET /v1/inbox?day=2027-02-14 as active vendor returns today, date, enabled, kind and rows. Omit day for today. Each row includes account, revision, events, read, due, done, plans, extras, away and pending orders.
- POST /v1/delivery as active vendor accepts toggle, read, accept, decline or deliver. Use due[].plan for both regular and extra rows. For tea use order instead. Send total from the sum of quantity times price. The server verifies prices. Monthly and extra rates use the delivery weekday and current catalogue at posting. Tea rates are saved on order.

Mutations return HTTP 200 with {"ok":true}. Refresh after a write. Errors use {"error":"message"}. Check invalid input on 400, sign in on 401, renew on 402, check ownership on 403, refresh on 409 and reduce oversized bodies on 413.

## 7. Security

The server resolves shop identity from the key, checks the approved account and matching phone and rejects unknown fields. A stale revision cannot overwrite newer changes. Never put credentials in URLs. Restrict web origins and use HTTPS. The existing development access keys require lifecycle controls before public deployment.

## 8. Tests

On isolated MongoDB run npm run test:delivery, npm run test:saas and npm run test:upi. See README.md for the demo ledger tests. In Postman save a plan, refresh the session, add an extra, inspect both days as vendor and settle the extra once. Retry with the stale revision and expect 409. Confirm the regular quantity is unchanged the following day.

## 9. Deploy

Follow README.md for Node 24, MongoDB, Tesseract and environment variables. Run npm ci, npm run init and npm start in the backend. Restart the API with the new dependencies and publish both frontend directories together. Configure JWT_SECRET for production and see README.md for deployment settings. Confirm GET /health and test with a linked account.

## 10. Verification and limits

See verification.txt for checks covering route wiring, validation, cross-shop access, subscription gates, account linkage, calendar boundaries, cash and credit, duplicate submissions, mobile-width browser interaction and database upgrade. The mobile app is browser based. Some event text and errors are English. Background device push, live banking, high-volume load testing and native builds are outside this development release.
