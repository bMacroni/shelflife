# Shelf Life

A small meal plan app for one household. Plan the week (Sunday to Saturday), save recipes by pasting a link, and get a grocery list split by store (Aldi, Trader Joe's) and by section, with your weekly staples added for you.

It's a web app you add to the Android home screen. The full design is in issue #1.

## Set it up

1. **Database.** In the Vercel project, open **Storage**, add **Neon**, and connect it to this project. That sets `DATABASE_URL` for you. (Or make a free database at neon.tech and copy its pooled connection string.)
2. **Tables.** Open the database in the Neon console, go to **SQL Editor**, paste all of `db/schema.sql`, and run it. Running it again is safe.
3. **Optional AI help.** Add `ANTHROPIC_API_KEY` in Vercel's environment variables. Without it, recipe import still works for most recipe sites, and new grocery items land in "Unsorted" until you place them once.
4. **Deploy**, then open the site and go to `/setup` to make the first account and the household.
5. **Invite the other adult.** Go to **More > Household**, copy the invite link, and send it. They make their own account from that link.
6. **Someone who wants their own household.** On **More > Household**, tap **Make a new household link** under *Start a separate household* and send it. The link opens the setup page for them, makes a fully separate household, works once and lasts 7 days. You don't need `ALLOW_NEW_HOUSEHOLDS` for this.
7. **Install on Android.** In Chrome, open the menu and tap **Add to Home screen**.

## Run it on a computer

```
npm install
cp .env.example .env.local   # then fill in DATABASE_URL
npm run db:setup             # creates the tables
npm run dev
```

## Life dashboard

A read-only API at `/api/dashboard` gives tonight's dinner and the grocery items still left, behind a secret key. It's off until `SHELFLIFE_DASHBOARD_KEY` is set. How to turn it on and call it: [docs/dashboard-api.md](docs/dashboard-api.md).

## Use it from Claude

Shelf Life is also an MCP server at `/api/mcp`. Add `https://<your-site>/api/mcp` as a custom connector in Claude, sign in with your Shelf Life account, and Claude can plan meals, save recipes and work the grocery list. Steps and the list of tools: [docs/mcp.md](docs/mcp.md).

Checks: `npm run lint` (type check), `npm test`, `npm run build`.

## How it's put together

- Next.js (App Router) with server actions, Tailwind for styles.
- Neon Postgres through `@neondatabase/serverless`. All queries live in `src/lib/` and every one is limited to the signed-in household.
- Sign-in is email and password, stored hashed (scrypt), with a session cookie that lasts 90 days.
- The list and shop screens check for changes every few seconds, so both phones stay in step while you shop.
- Recipe import reads the recipe data most sites publish. If a page has none, it asks Claude to read it (when a key is set), and otherwise saves the link with a title. Some sites (Budget Bytes, for one) block servers from reading them; for those, copy the recipe on your phone and use **Paste the recipe text**, which sorts it into title, servings, ingredients and steps with plain rules.
