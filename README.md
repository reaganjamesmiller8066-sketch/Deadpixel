# DEADPIXEL

For hosting, moving your local catalog and importing multiple games, see [Publishing DEADPIXEL](docs/publishing.md).

A browser gaming platform with a React interface, an Express API, isolated game hosting, a persistent catalog and an administrative control center. Eight original HTML5 games are included. Local mode uses SQLite and local object storage so the application can be explored without cloud credentials.

## Local installation

Use Node.js 22.13 or newer and npm. Node 24 is used in the container build.

    npm ci
    npm run dev

Open [DEADPIXEL](http://127.0.0.1:3000). The isolated game service runs at [localhost:3001](http://localhost:3001). Keep both ports available. The first launch seeds the catalog and creates the database under work/data. Changes persist across restarts.

Copy .env.example to .env to change settings. If ports change, update both origins as well. Origins must have no trailing slash. Keep the application and game hostnames distinct.

### Local accounts and administration

Register in the interface. Local verification and reset emails are written as JSON files in work/data/outbox instead of being delivered. Open the link in the corresponding file while signed in to verify the account. These files contain sensitive, short-lived tokens and are intended only for local development.

After verifying the first account, grant it owner access with:

    npm run bootstrap-owner -- your-verified-email@example.com

Refresh the browser and open /admin from the account menu. The bootstrap command refuses to grant another owner after one exists. The owner can assign roles in the dashboard. Administrators manage games and players, while moderators review reports and view analytics.

## Architecture

| Area | Location |
| --- | --- |
| Browser routes and interface | src/ |
| API, authorization and validation | server/api.js, server/admin.js, server/auth.js |
| Database adapters | server/store.js |
| Catalog and initial data | server/catalog.js, shared/catalog.js |
| Storage and isolated hosting | server/storage.js, server/game-host.js |
| ZIP and external imports | server/importer.js, server/embed-check.js |
| Sessions, scores and achievements | server/activity.js |
| Original games and artwork | public/games/builtin/, public/art/ |
| Security rules and indexes | firestore.rules, firestore.indexes.json |

The browser accesses application data through the API. The Firestore client rules deny direct access, including from administrators. The server uses the Firebase Admin SDK with IAM credentials and checks application roles on each request.

The database stores games, categories, collections, users, username reservations, favorites, ratings, play sessions, played-game and day relationships, achievements, score challenges and submissions, reports, imports, audit logs, search events and site settings. Relationship documents keep user records bounded. IDs and timestamp fields support cursor pagination. Search uses indexed title and tag tokens. The index generator is scripts/indexes.js.

## Production configuration

Cloud services require your own project and credentials. No cloud credentials are included.

1. Create a Firebase project and Firestore database. Enable Email/Password in Authentication. Add the application domain to Authentication authorized domains. Configure the email templates and action URL for verification and reset.
2. Create a Firebase web app and set FIREBASE_WEB_API_KEY, FIREBASE_WEB_APP_ID, FIREBASE_AUTH_DOMAIN and FIREBASE_PROJECT_ID. The web API key identifies the Firebase project and is intended for the client. Restrict it appropriately in Google Cloud.
3. Configure Application Default Credentials for the API service. Prefer workload identity on your host. For a controlled server, set GOOGLE_APPLICATION_CREDENTIALS to a protected service-account file outside the repository. Grant only the Firestore and Authentication permissions needed by the service.
4. Deploy the rules and indexes with the Firebase CLI.

       npx firebase deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID

   Wait for composite indexes to finish building.
5. Create two R2 buckets. R2_BUCKET holds game assets and artwork. R2_PRIVATE_BUCKET holds original ZIPs for retry and must remain private. Create an R2 API token with access limited to these buckets and set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY. Keep all storage credentials on the server.
6. Set DATA_MODE=firebase, STORAGE_MODE=r2, APP_ORIGIN=https://arcade.example and GAME_ORIGIN=https://games.example.net. Use separate hostnames, preferably separate registrable domains. Terminate TLS at your hosting platform or reverse proxy. Do not set a cookie domain shared with the game host.
7. Build and run the API and isolated game service as two deployments from the same source.

       npm ci
       npm run build
       npm start

   In the second deployment run npm run start:games. Set GAME_PORT to the listening port supplied by the host, or use PORT. The game service needs R2 read access to the asset bucket and the same origins. It does not need Firebase credentials or access to the private ZIP bucket. Supply the bucket names and an appropriately scoped read-only R2 token there.

   The API listens on PORT. Set TRUST_PROXY_HOPS only to the exact number of trusted proxy hops. Configure ingress request size for 100 MB uploads and a response timeout long enough for validation and R2 writes. Apply edge rate limits before exposing multiple API instances.
8. Seed the catalog once using the API service environment and credentials.

       npm run seed

   Register and verify the first account, sign in so its verified status reaches the API, then run npm run bootstrap-owner with the email in the same environment.

The included Dockerfile builds the web assets and installs only runtime dependencies in the final image. Run the same image with node scripts/start-games.js for the game service. Pass secrets through your deployment's secret manager. The production configuration refuses local database/storage modes or shared hostnames.

### External games

Set EXTERNAL_GAME_HOSTS to a comma-separated list of exact HTTPS hostnames. Redirect destinations must also be allowed for iframe loading. The importer never proxies game content. The optional embedding check performs a DNS-validated, address-pinned HTTPS HEAD request without following redirects. It reports blocking headers, likely compatibility or an unknown result. HEAD responses cannot guarantee a successful iframe load. Preview the game and use the external-open fallback when a host blocks embedding.

## Upload and publishing

1. Open **Admin → Games → Add game** and create a draft with its title, slug, category and source.
2. For HTML5, upload a ZIP containing a nonempty index.html and its assets. A single nested entry point is supported. For WebGL, include the JavaScript loader, uncompressed .wasm and .data files. Preserve relative paths. Threaded WebGL builds that require cross-origin isolation are outside the supported iframe configuration.
3. Upload PNG, JPEG or WebP thumbnail and banner images. Each image is limited to 5 MB.
4. Preview the draft, then publish it. Publishing and unpublishing update public discovery immediately. The import history displays validation results and supports retry and deletion of unattached imports.
5. Use **Homepage** to choose the featured game, edit ordered picks and reorder or disable discovery sections. Use **Collections** to manage ordered game IDs and publication status.

ZIP uploads are limited to 100 MB compressed, 300 MB expanded, 5,000 entries and 150 MB per entry. The importer rejects unsafe paths, symlinks, duplicate paths, encrypted files and unsupported extensions. Uploaded code is stored without executing it on the server. Game assets are served from the isolated host with restrictive iframe permissions. Package uploads require a trusted administrator.

## Game integration

Games load in a sandboxed iframe. Administrators can enable the optional forms and pointer-lock permissions per game. The player also exposes fullscreen. Game sessions are tracked when a published game page opens, with periodic duration updates and an end signal on navigation when available. An open is not treated as a completed game.

The included Cipher Sprint demonstrates verified score integration. Its iframe sends a message to the parent:

    parent.postMessage({
      type: 'offset:challenge',
      requestId: crypto.randomUUID()
    }, APP_ORIGIN);

The parent checks the iframe window, origin and game identity, then calls POST /api/scores/challenge for a verified player. The server returns a challenge ID and questions without answers. The game sends offset:submit with requestId, id and an array of ten integer answers. The parent calls POST /api/scores/submit and returns an offset:response message with the matching request ID and result. The server checks challenge ownership, expiry, single use and elapsed time, then calculates the score itself.

This integration validates answers and timing. It cannot prove that a human played. Other games need their own server-side validator and an explicitly registered message handler before their scores can enter verified rankings. Arbitrary client score totals are never accepted. Weekly and monthly rankings use UTC calendar periods. Starting a new season resets those rankings while preserving all-time scores.

## Testing

    npm test
    npx playwright install chromium
    npm run test:e2e
    npm run test:rules
    npm run test:firebase

The API tests use isolated local databases. Browser tests cover discovery, search, filters, mobile navigation, player reload and fullscreen, registration and verification, favorites, history, score validation, admin uploads, WebGL, publication and external fallback. The Firestore rules test requires Java and starts the emulator. It checks that client reads and writes are denied and that the server adapter works.

The Firebase workflow test starts Authentication and Firestore emulators and verifies registration, email verification, favorites and authorization through the actual server adapter. See docs/schema.md for document fields.

The local tests do not establish live Firebase email delivery, IAM permissions, R2 access or third-party embedding behavior. Verify those against your deployment before launch. Production deployment also needs operational monitoring, backups, secret rotation, abuse controls and a privacy and retention policy. Analytics breakdowns use up to 500 recent records, which the dashboard labels as a sample. Local rate limiting is per process, so use shared edge limits for a multi-instance deployment.

The Firebase CLI is a development dependency. At the locked versions, npm reports moderate transitive advisories in that CLI. The runtime dependency audit is clean. The container excludes development dependencies from the final image.
