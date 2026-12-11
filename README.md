# To-Do List Web App

A to-do list with user accounts: sign up, log in, create lists, and add, edit,
tick off and delete items. Each user sees only their own data.

## Submission details (fill in before submitting)

| Item | Value |
| --- | --- |
| Live URL | _add after deploying_ |
| Repository | _add after pushing_ |
| Test account | `judge@example.com` / `JudgeDemo123!` (create it with step 4 below) |

## Stack and hosting

- **Server:** Node.js 22 + Express
- **Database:** PostgreSQL (hosted on Neon). Locally, PGlite is used, so no install is needed.
- **Frontend:** plain HTML, CSS and JavaScript (no build step)
- **Hosting:** Render (web service)

## Run locally

Needs Node.js 22 or newer.

```bash
npm install
npm run seed   # optional: creates the test account with sample lists
npm start      # open http://localhost:3000
npm test       # runs the automated tests
```

Local data is saved in `.data/`. Delete that folder to start again.
Run `npm run seed` only while the server is stopped.

## Deploy (Neon + Render)

1. **Push to GitHub.** In the project folder:
   ```bash
   git init && git add . && git commit -m "To-do app"
   git branch -M main
   git remote add origin <your-repo-url>
   git push -u origin main
   ```
2. **Create the database.** Sign up at neon.com, create a project and copy the
   connection string. Make sure it ends with `?sslmode=require` (or has it among
   its options).
3. **Create the web service.** At render.com choose **New > Blueprint** and pick
   your repository (it reads `render.yaml`). When asked, paste the connection
   string as `DATABASE_URL`. The tables are created automatically on first start.
4. **Create the test account** on the live database, from your own computer:
   ```bash
   # macOS / Linux
   DATABASE_URL="your-connection-string" npm run seed
   ```
   ```powershell
   # Windows PowerShell
   $env:DATABASE_URL="your-connection-string"; npm run seed
   ```
5. **Check the live site** using the checklist below, then fill in the table above.

### Checklist for the live URL

- [ ] Sign up, log out, log in again; refresh keeps you logged in
- [ ] Empty fields, wrong password and duplicate email show clear errors
- [ ] Create, rename and delete a list (with confirmation)
- [ ] Add, edit, tick, untick and delete an item; the open count changes
- [ ] The same account on a phone shows the same data
- [ ] Opening the site in a private window goes to the login page

## Project structure

```
todo-app/
├── server/
│   ├── index.js        Starts the app
│   ├── app.js          Express setup, security headers, pages
│   ├── auth.js         Sessions and the "must be logged in" check
│   ├── db.js           Database connection (Postgres or PGlite)
│   ├── schema.sql      Database tables
│   ├── validate.js     Input checks
│   ├── routes/
│   │   ├── auth.js     Sign up, log in, log out
│   │   ├── lists.js    Lists, and adding/viewing their items
│   │   └── items.js    Edit, tick and delete items
│   └── views/          HTML pages: login, signup, app
├── public/             Files the browser may download
│   ├── css/styles.css
│   └── js/             api.js (server calls), auth.js, app.js
├── scripts/seed.js     Creates the test account
├── test/api.test.js    Automated tests
├── .github/workflows/ci.yml   Runs tests on every push
├── render.yaml         Hosting settings
├── .env.example        Settings needed in production
├── .gitignore
├── package.json
└── package-lock.json
```

## API

All requests that change data need the header `X-Requested-With: todo-app`.

| Method and path | Purpose |
| --- | --- |
| `POST /api/auth/signup`, `/login`, `/logout` | Accounts |
| `GET /api/auth/me` | Who is logged in |
| `GET, POST /api/lists` | See or create lists |
| `PATCH, DELETE /api/lists/:id` | Rename or delete a list |
| `GET, POST /api/lists/:id/items` | See or add items |
| `DELETE /api/lists/:id/completed` | Clear done items |
| `PATCH, DELETE /api/items/:id` | Edit, tick or delete an item |

## Security

- Passwords are hashed with bcrypt.
- Session cookies are `HttpOnly`, `SameSite=Lax` and `Secure` in production; they last 7 days.
- Every database query is limited to the logged-in user, and uses parameters (no SQL injection).
- User text is never inserted as HTML.
- Failed logins and sign-ups are rate limited.
- No secrets are stored in the repository.

## Stretch goals included

All/Open/Done filter, clear completed, CI, dark mode (follows the device),
keyboard and screen-reader labels (not formally audited).

## Known issues

- On Render's free plan the app sleeps after 15 minutes without visitors; the next
  visit takes about a minute. Open it shortly before judging, or use a paid plan.
- No password reset or email verification.
- The test account is shared, so judges' changes remain. Run the seed again to reset it.
- Lists and items are shown in the order they were created.
- Changes made on another device appear after a refresh.

## Working as a team

Create a branch per change, run `npm test`, then open a pull request.
Any new database query on lists or items **must** filter by the logged-in user,
and needs a test in `test/api.test.js`.
