# LeadDesk

LeadDesk is a small lead manager built for the Cybersync Technologies Software Development internship assessment. It has a public enquiry form and a password-protected admin area for reviewing and updating leads.

## Technology stack

* **Frontend:** React + Vite
* **Backend:** Node.js + Express.js
* **Database:** MongoDB + Mongoose
* **Validation:** HTML form validation + Zod server validation
* **Authentication:** Environment-configured admin password + Express session stored in MongoDB
* **Security / operations:** Helmet, CORS, HTTP-only session cookie, honeypot, IP rate limit, qualified-lead webhook retry worker
* **Tests:** Jest, Supertest and mongodb-memory-server
* **Deployment:** Vercel (frontend), Render (backend), MongoDB Atlas (database)

## Features implemented

### Public enquiry form

The form collects name, email, Indian 10-digit mobile number, company, budget and message. The browser validates required fields, email and phone format. The API independently validates every field with Zod. A hidden honeypot field rejects automated submissions. The API limits an IP address to five submissions in one hour.

When the same email **or** phone number is submitted again within 24 hours, the existing lead is updated rather than creating another record. The existing status and its history are preserved.

### Admin area

The admin signs in using `ADMIN\_PASSWORD`, stored only in the backend environment. Express sessions use an HTTP-only cookie and a MongoDB session store outside test mode. The dashboard lists leads newest first, searches by name/email/phone, filters by budget, changes status, shows status history and exports the current filtered list as CSV.

Every status transition is timestamped. A transition to `qualified` creates a webhook delivery job.

### Automated operations

* A scheduled worker checks pending qualified-lead webhook jobs every minute.
* Webhook failures are retried with increasing delays. After five failed attempts, the delivery is marked failed.
* `POST /api/cron/daily` returns yesterday's lead counts grouped by status and budget. Yesterday is calculated using India Standard Time. The endpoint requires the `x-cron-secret` header. Counts include leads created during the previous IST calendar day, grouped by their current status and budget.
* See [OPERATIONS.md](./OPERATIONS.md) for non-developer instructions.

## Run locally

### Requirements

* Node.js 20 or newer
* npm
* MongoDB running locally, or a MongoDB Atlas connection string

### Setup

1. Clone the repository.
2. Copy `server/.env.example` to `server/.env` and set the backend values.
3. Copy `client/.env.example` to `client/.env`; keep `VITE\_API\_URL=http://localhost:5000` for local development.
4. Set `MONGODB\_URI`, `ADMIN\_PASSWORD` and `SESSION\_SECRET` before starting the server.
5. Install dependencies from the repository root:

```bash
   npm install
   ```

6. Start both applications:

```bash
   npm run dev
   ```

7. Open `http://localhost:5173` for the public enquiry form. Open `http://localhost:5173/admin/login` for admin access.

The API runs on `http://localhost:5000` by default.

### Environment variables

|Variable|Required|Description|
|-|-|-|
|`PORT`|No|Backend port; defaults to `5000`|
|`NODE\_ENV`|No|Set to `production` for deployment|
|`MONGODB\_URI`|Yes|MongoDB connection string|
|`CLIENT\_URL`|Yes in production|Exact frontend origin allowed by CORS|
|`ADMIN\_PASSWORD`|Yes|Admin password; configure only in the backend environment|
|`SESSION\_SECRET`|Yes|Long, random secret used to sign the session cookie|
|`QUALIFIED\_WEBHOOK\_URL`|Yes for webhook delivery|Destination receiving `lead.qualified` JSON POST requests|
|`CRON\_SECRET`|Yes for daily endpoint|Secret expected in the `x-cron-secret` header|
|`VITE\_API\_URL`|Yes for deployed frontend|Public backend base URL, e.g. the Render service URL|

Do not commit `.env` files, real passwords, database credentials or webhook secrets. The `.env.example` file contains names and placeholders only.

## Run tests

From the repository root:

```bash
npm test
```

The automated tests cover invalid email, invalid Indian phone number, missing required data, a valid submission, honeypot rejection, duplicate email, duplicate phone, the sixth submission from one IP, status history and webhook-job creation. `mongodb-memory-server` provides a temporary database for the test run.

## Deploy

### MongoDB Atlas

Create a database and copy its connection string into the Render `MONGODB\_URI` environment variable. Configure the Atlas network access list to permit the Render service to connect.

### Backend on Render

* Create a Node web service from this repository.
* Root directory: `server`
* Build command: `npm install`
* Start command: `npm start`
* Add `MONGODB\_URI`, `CLIENT\_URL`, `ADMIN\_PASSWORD`, `SESSION\_SECRET`, `QUALIFIED\_WEBHOOK\_URL`, `CRON\_SECRET` and `NODE\_ENV=production` in the Render environment settings.
* Use the service URL as the frontend's `VITE\_API\_URL`.

### Frontend on Vercel

* Import the same repository into Vercel.
* Set the root directory to `client`.
* Framework preset: Vite.
* Build command: `npm run build`
* Output directory: `dist`
* Add `VITE\_API\_URL` with the deployed Render API URL.
* After deployment, set the exact Vercel origin as `CLIENT\_URL` in Render and redeploy the backend.

After deploying, test a public enquiry, admin login, status change, CSV export and a qualified-lead webhook. Keep the test admin password out of the repository; send it separately in the submission email as requested.

## Part 3 – Bug hunt

The supplied login code has these problems:

1. It compares the submitted password directly against a database value; passwords must be stored as salted hashes and checked with a password-hashing function.
2. It accepts unvalidated request values; validate the email and password before using them.
3. It does not limit attempts, allowing password guessing; apply login rate limiting.
4. It accepts request objects directly in a MongoDB query; validate types to prevent NoSQL operator injection.
5. It puts the user ID directly in a cookie; use a server-side session identifier instead of trusting a client-provided user ID.
6. The cookie is missing `HttpOnly`, `Secure` in production and an appropriate `SameSite` setting.
7. It returns the complete user document; return only fields safe for the client.
8. It reveals the submitted email in the error; use the same generic error for an invalid email or password.
9. It has no asynchronous error handling; pass database/session errors to centralized error handling.
10. It does not rotate the session after authentication; regenerate the session to reduce session-fixation risk.
11. It does not address cross-site request forgery; protect authenticated state-changing requests with same-site cookies and an origin/CSRF check.

A safer version, assuming `User.passwordHash` stores a bcrypt hash, `requireAllowedOrigin` checks the expected browser origin, and `express-session` is configured with a persistent store and an HTTP-only, Secure-in-production, SameSite cookie:

```js
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');

const loginRateLimiter = rateLimit({ windowMs: 15 \* 60 \* 1000, limit: 5 });

app.post('/api/login', loginRateLimiter, requireAllowedOrigin, async (req, res, next) => {
  try {
    const input = z.object({
      email: z.string().trim().email().max(254),
      password: z.string().min(1).max(200)
    }).safeParse(req.body);

    if (!input.success) {
      return res.status(400).json({ error: 'Enter a valid email and password.' });
    }

    const email = input.data.email.toLowerCase();
    const user = await db.users.findOne({ email });
    const validPassword = user
      ? await bcrypt.compare(input.data.password, user.passwordHash)
      : false;

    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = String(user.\_id);
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        return res.json({
          ok: true,
          user: { id: String(user.\_id), email: user.email }
        });
      });
    });
  } catch (error) {
    return next(error);
  }
});
```

## Part 4 – Design question (under 200 words)

At 50,000 leads per day, the first bottlenecks would likely be database queries, write bursts, search operations and synchronous background tasks. As data grows, unindexed queries and loading all leads at once would make the dashboard and CSV exports slower. Webhook delivery could also become unreliable during traffic spikes.

I would improve the system by:

1. Adding appropriate MongoDB indexes and cursor-based pagination.
2. Moving webhook delivery to a durable background job queue with retries.
3. Using Redis for distributed rate limiting and caching.
4. Streaming large CSV exports instead of loading everything into memory.
5. Scaling API instances horizontally and monitoring database performance.
6. Introducing database backups, logging and alerting.

I would also archive older records if necessary and consider a dedicated search service when search requirements outgrow MongoDB.

The first priority would be maintaining reliable lead capture while ensuring the dashboard remains responsive for all 20 staff members.

## Part X – Automated operations

### X1 – SOP-07 end-of-day update

Use this exact format at 18:30. Update the hours to the actual time spent before submitting:

```text
Done: Reviewed requirements; implemented the enquiry form and lead API; added admin lead management | Blocked: none | Next: Complete verification of tests and deployment | Hours: 1
```

### X2 – Daily task automation

**Task:** Prepare and send the daily lead summary.

1. **Trigger:** A daily scheduled run at 18:30 IST.
2. **Fetch:** Call the protected daily summary endpoint and retrieve yesterday's lead counts by status and budget.
3. **Format:** Turn the JSON response into a short summary for the team.
4. **Send:** Deliver the summary through the team's configured email or automation tool (for example, n8n or Make).
5. **Human check:** A team member checks that the date and counts look correct and follows up on unusual changes.
6. **Failure detection:** The automation records the HTTP status and response. A failed request or missing response is logged and reported to the responsible administrator.

**Tools:** LeadDesk API, MongoDB, a scheduler such as n8n/Make, and team email. The daily endpoint itself is implemented in this project; the external notification workflow needs the organisation's chosen account and credentials.

### AI assistance disclosure

AI assistance was used to draft the initial project structure, implementation boilerplate, UI component scaffolding, test cases and documentation. Before submission, the developer must run the tests, review the complete code, verify the live deployment and be able to explain and modify each part during the interview.

## Visual direction

The interface uses a clean CRM layout: left-side navigation, a top workspace bar, search and budget filters above a lead table, and a record detail/history panel. Typography combines a Lora serif hero heading as an accessible visual approximation of HubSpot's serif-led display style, Montserrat for CRM headings, and Open Sans for interface text (Bitrix24's published pairing). Roboto is included as a fallback/alternative corresponding to Zoho CRM's published accessibility font option; Zoho Puvi and HubSpot's custom font families are not copied or redistributed. The layout borrows HubSpot's lighter spacing and Zoho's left navigation/list layout, with Bitrix24-style clear action controls.

