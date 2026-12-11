# LiveKit meeting sessions

Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` in `backend/.env` with the
credentials from a LiveKit Cloud project. The API secret is only used by the backend; browsers
receive short-lived participant tokens scoped to one room.

Products are the demo projects in this application. Every create request provisions a new LiveKit
room and inserts a separate row into `meeting_sessions`; the row stores an SHA-256 token hash for
lookup and an encrypted copy of the link token so authorized product users can retrieve their
existing links.

## API

All routes are under `/api`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/products/:productId/meetings` | Signed in, `product.manage` | Create a LiveKit room and meeting session. Returns its `id`, `status`, `createdAt`, and shareable `joinUrl`. |
| `POST` | `/meeting/create/:productId` | Signed-in `product.manage` user, or browser caller from an allowlisted product website | Create and store a new session for the product. Every request creates a separate meeting session. |
| `POST` | `/public/products/:productId/meetings` | Browser-public, product website origin allowlisted | Create a new session from an external website. Returns the new `joinUrl`; limited to 5 requests per minute per IP. |
| `GET` | `/products/:productId/meetings` | Signed in, `product.read` | List this product's sessions with status, timestamps, and shareable URLs. |
| `POST` | `/products/:productId/meetings/:meetingId/end` | Signed in, `product.manage` | End the session and delete its LiveKit room. |
| `GET` | `/meetings/:token` | Public | Resolve a meeting link and return the product name and session status. |
| `POST` | `/meetings/:token/join` | Public, rate-limited | Accepts `{ "name": "Guest" }`; returns `{ "serverUrl": "wss://…", "token": "…" }` for joining the room. |

The public token is a bearer link: anyone holding it may join until the session is ended. It is
generated with 256 bits of randomness and is not stored in plaintext.

## Create sessions from an external website

Add the calling website's exact hostname to the product's **Allowed domains**. Anonymous browser
requests check the request's `Origin` against that list (and the product URL's hostname), enable
credential-free CORS only for an allowed origin, and rate-limit room creation. The Integrations page
uses the same endpoint with the signed-in user's `product.manage` permission. No LiveKit secret or
MetaMate login cookie belongs in customer website code.

The Integrations page uses the frontend `VITE_API_PUBLIC_URL` setting when provided. In development,
it builds the endpoint host from `VITE_API_PROXY_TARGET` and `VITE_API_URL`; in production a relative
`VITE_API_URL` resolves against the MetaMate app origin. Set `VITE_API_PUBLIC_URL` to the public
API base (including `/api`) when the API is hosted separately.

```js
async function startDemo() {
  const response = await fetch(
    "https://YOUR_METAMATE_API_HOST/api/meeting/create/PRODUCT_ID",
    { method: "POST" },
  );
  if (!response.ok) throw new Error("Could not start the demo");
  const { joinUrl } = await response.json();
  window.location.assign(joinUrl);
}

document.querySelector("#view-demo")?.addEventListener("click", () => {
  void startDemo().catch((error) => {
    console.error(error);
    alert("Unable to start the demo. Please try again.");
  });
});
```

Each successful request provisions and stores a separate meeting session. The returned `joinUrl`
uses the configured `PUBLIC_APP_URL`, so set that to the public MetaMate web-app origin.

## Storage

`meeting_sessions` contains:

| Column | Purpose |
| --- | --- |
| `id` | Session UUID primary key. |
| `entity_id`, `product_id` | Owning workspace and demo product; cascade when either is deleted. |
| `room_name` | Unique LiveKit room name. |
| `token_hash`, `token_enc` | Unique SHA-256 lookup hash and encrypted share token. |
| `status` | `created`, `active`, or `ended`. |
| `created_by` | User who provisioned the room; set null if that user is removed. |
| `started_at`, `ended_at`, `created_at` | Session lifecycle timestamps. |

The migration is `src/database/migrations/sql/004_meeting_sessions.sql` and runs at API startup
with the existing SQL migration runner.
