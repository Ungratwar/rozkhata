# RozKhata v6 | Reusable application structure

This edition adapts node-express-boilerplate-master to the RozKhata v6 contract. No external starter or private library is required. Each package installs independently. See README.md for the route map, role matrix, test plan and deployment steps. FILES.txt lists paths relative to the package directory.

## Extend an Angular feature

1. Start with src/app/features/customer in the app or src/app/features/admin in the console. Use a standalone component with separate .ts, .html and .scss files. Keep forms typed and display only permitted actions. Extract independent panels as child components.
2. Define each request and response in the feature's .model.ts. Reuse common types from core/models. Implement requests in .service.ts using the typed FeatureApi base where applicable. Use the environment API URL and keep credentials out of components.
3. Export a lazy route in .routes.ts. Register it in src/app/app.routes.ts and add any permitted links in layout. Keep the authentication, role and licence checks. Only the server grants access.
4. Reuse the interceptors and AuthService. Keep tokens in memory. Do not retry writes under another user's session. Release subscriptions on destruction. Test invalid input, server rejection, concurrent refresh, role changes and success. Run npm test and the production build in each affected client.

## Extend the API

Use the catalogue feature as a working example. Keep src/index.js responsible for startup and src/app.js for middleware and routing. npm start runs src/index.js. backend/server.js is a compatibility launcher.

1. Define a Joi schema under src/validations. Explicitly allow the fields for each action. Never use a body object directly as a database filter or update.
2. Implement domain logic in src/services. Derive account scope from authenticated identity, check object ownership, compute prices from authoritative data and protect repeated mutations with a unique request or revision condition.
3. Wire the service through src/controllers and src/routes/v1. The helper in src/routes/feature.js checks for missing handlers, schemas and roles at startup. Each protected entry supplies the method, path, action name, permission identifier and licence requirement. Map the permission to roles in src/config/roles.js. Register the router in src/routes/v1/index.js and update src/docs/swaggerDef.js. Run npm run docs. Keep public exceptions explicit.
4. Add indexes and validators in src/models/*.model.js and src/models/index.js and synchronize the standalone MongoDB package. Test on an isolated database including attempts by a different account, expired subscriptions, malformed requests and duplicate submissions. Review stored audit metadata for sensitive values.

## Upgrade and production controls

- Back up the existing database and test restoration. With the intended MONGODB_URI and ROZ_DB exported, run npm ci and npm run init in RozKhata-Backend. This adds auditEvents. Use the demo archive only on a separate development database. The database package contains clean and demo archives plus JSON exports. JSON alone does not recreate indexes or validators.
- Supply environment variables through the host. The example file is a template. To load a populated local .env for the API with Node 24, use node --env-file=.env src/index.js. Initialization uses exported environment variables. Do not commit secrets. Use distinct random values of at least 32 characters for ADMIN_KEY, JWT_SECRET and any bank connector secret.
- In production, leave ALLOW_LEGACY_KEYS=0. Clients exchange a private key through POST /v1/auth/login for a JWT before accessing protected actions. Update older integrations before switching. The activation claim and bank connector have independent credentials. Password resets do not revoke private sign-in keys.
- For POST /bank-credit configure BANK_WEBHOOK_SECRET only on the server and trusted adapter. Send x-bank-timestamp as Unix seconds within five minutes of server time. Send x-bank-signature as the lowercase hex HMAC-SHA256 of the timestamp, a literal dot and the exact raw JSON body bytes, using that secret. Never reserialize after signing. The key-only BANK_FEED_KEY fallback is for development without a signing secret. Without a signing secret the production connector rejects requests. Reconcile against independent bank records before approving manual proofs.
- Use exact trusted origins, HTTPS and the supplied nginx.conf.example templates. Enable LOCAL_PROXY only behind a controlled local proxy. Restrict MongoDB access, separate migration privileges from runtime privileges and monitor audit writes. Audit records are best effort. Define retention and secure backups before launch.
- The current administrator key is shared. Use individual administrator identities and stronger authentication before granting broad operational access. Arrange independent security review, dependency checks, device testing and deployment testing before public release.

## Mapping to the supplied Express project

| Area | RozKhata implementation |
| --- | --- |
| Process and HTTP | src/index.js opens MongoDB and starts the service. src/app.js assembles Express and Socket.IO with injected database and clock. |
| Configuration | src/config/config.js validates plans. security.js checks secrets and origins. roles.js maps feature permissions. tokens.js contains expiration settings. |
| Authentication | src/config/passport.js implements the existing bearer strategy using jsonwebtoken and revocable MongoDB sessions. No Passport dependency is required. |
| Logging | src/config/morgan.js and logger.js implement metadata-only request logging. src/middlewares/audit.js stores audit events. No Morgan dependency is required. |
| Routes | src/routes/v1/index.js registers auth, user, registration, catalogue, delivery, pricing, payment and development docs routes. User profile stays at GET /v1/session. The signed connector stays at POST /bank-credit. |
| Controllers and services | Each directory exposes index.js exports. Auth, email and token lifecycles are separated. User, catalogue, registration, pricing, payment and delivery handlers use dedicated files. |
| Data | The 20 collection definitions in src/models use native MongoDB validators and indexes. user.model.js and token.model.js provide access to existing identity and session collections. Plugins handle pagination and field selection. |
| Middleware and utilities | Authentication, rate limiting, validation, audit and errors are independent. ApiError, catchAsync and pick follow the supplied conventions. See LICENSE.boilerplate for attribution. |
| Documentation | src/docs/openapi.json describes 34 paths. GET /v1/docs serves the JSON during development. The Postman collection focuses on delivery. See README.md for response fields and error handling. |
| Tooling | Uses npm lockfiles, Node's test runner and integration scripts in tests/integration, tests/unit, tests/fixtures and tests/utils. Angular keeps Jest. The upstream starter's CLI, hooks, old dependency lockfile and example user CRUD are omitted. |

### Container and process options

Use Node 24 and npm ci for local development as shown in README.md. For Docker, copy .env.example to .env and populate unique secrets before starting. Use a local development file with no live email or bank credentials. Docker Compose development uses an internal MongoDB service and the production configuration expects a managed database. Never mount production data in tests.

    docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
    docker compose -f docker-compose.test.yml up --build --abort-on-container-exit --exit-code-from test

For production, run the following from RozKhata-Backend after backup and staging verification. Provide the database connection and trusted origins in .env. Use a reverse proxy with TLS. Review forwarded IP handling before enabling proxy trust. The production container listens through a host loopback port.

    docker compose -f docker-compose.yml -f docker-compose.prod.yml build
    docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm api npm run init
    docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d

For a host with PM2 installed, export the environment variables and use pm2 start ecosystem.config.json from the backend directory. Choose one deployment method. Neither PM2 nor Docker was run during verification.
