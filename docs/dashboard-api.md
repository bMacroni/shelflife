# Dashboard API

A small, read-only API so another app (the life dashboard) can show **tonight's dinner** and **the grocery items still left to buy**, without signing in to Shelf Life and without the two apps sharing a database.

## Turn it on

The API is off until a key is set. With no key it answers `503`.

1. Make a long random key (at least 32 characters). On a computer with Node:

   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

   Or use a password manager's generator set to 40+ characters, letters and numbers only.

2. In Vercel, open the Shelf Life project, then **Settings > Environment Variables**. Add:
   - **Key:** `SHELFLIFE_DASHBOARD_KEY`
   - **Value:** the key from step 1
   - **Environments:** tick Production (and Preview if you want to test previews)

   Save, then redeploy (Deployments > the newest one > **...** > Redeploy) so the app picks it up.

3. Put the same key in the dashboard app's own settings. Don't put it in code, a repo or a chat.

To turn the API off again, delete the variable and redeploy. To change the key, edit the value, redeploy, and update the dashboard.

`SHELFLIFE_DASHBOARD_HOUSEHOLD_ID` is optional. With one household (the normal case) the API reads that one. If more households are ever set up, set this to the household's id, or the API answers `503`.

## Call it

```
GET https://<your-shelf-life-site>/api/dashboard
Authorization: Bearer <SHELFLIFE_DASHBOARD_KEY>
```

```
curl -H "Authorization: Bearer $SHELFLIFE_DASHBOARD_KEY" https://<your-shelf-life-site>/api/dashboard
```

Call it from the dashboard's **server**, not from a browser page, so the key never reaches a browser. Only `GET` is accepted, and the API never changes anything.

### Answers

| Status | Meaning |
| --- | --- |
| `200` | The snapshot below. |
| `401` | The `Authorization` header is missing or the key is wrong. |
| `503` | The API is off (no key set), or there's more than one household and no household id set. |

Responses are marked `Cache-Control: no-store`.

### The snapshot

```json
{
  "today": "2026-12-14",
  "tonight": {
    "date": "2026-12-14",
    "title": "Garlic noodles",
    "kind": "recipe",
    "recipe_id": "8b1f…",
    "source_url": "https://example.com/garlic-noodles",
    "servings": 4,
    "app_path": "/recipes/8b1f…"
  },
  "tonight_meals": [
    {
      "date": "2026-12-14",
      "title": "Garlic noodles",
      "kind": "recipe",
      "recipe_id": "8b1f…",
      "source_url": "https://example.com/garlic-noodles",
      "servings": 4,
      "app_path": "/recipes/8b1f…"
    },
    {
      "date": "2026-12-14",
      "title": "Side salad",
      "kind": "free_text",
      "recipe_id": null,
      "source_url": null,
      "servings": null,
      "app_path": "/week/2026-12-14"
    }
  ],
  "list": {
    "week_start": "2026-12-13",
    "items_left": 3,
    "unsorted": [],
    "stores": [
      {
        "name": "Aldi",
        "items_left": 2,
        "items": [
          { "name": "Onions", "quantity": "2", "section": "Produce" },
          { "name": "Milk", "quantity": "1 gallon", "section": "Dairy" }
        ]
      },
      { "name": "Trader Joe's", "items_left": 1, "items": [{ "name": "Naan", "quantity": "", "section": "Bakery" }] }
    ]
  }
}
```

- **`today`** is the household's date (America/Chicago).
- **`tonight_meals`** is everything planned today, in the order it's listed on the day (a day can hold several recipes or typed items, like a main and a side). It's an empty list when nothing is planned.
- **`tonight`** is the first entry of `tonight_meals`, kept for callers that show one dinner. It is `null` when nothing is planned today. `kind` is `"free_text"` for meals typed in, like "Leftovers"; those have no `recipe_id`. `app_path` opens the recipe (or the day) in Shelf Life; add it to the site's address.
- **`list`** is the list the List tab shows today: the coming week's list from Saturday on, this week's otherwise. It counts only items not checked off and not marked "have it". Items are grouped by store in each store's walking order. `unsorted` holds items with no store or section yet. Stores with nothing left are left out.
- The list is worked out from the current plan and staples each time, the same way the List tab builds it, so it's right even if nobody has opened the List tab lately. Reading it saves nothing.
