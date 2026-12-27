# Shelf Life in Claude (MCP connector)

Shelf Life has an MCP server at `/api/mcp`, so Claude can read and change the meal plan, recipes and grocery list from a chat. Each person signs in with their own Shelf Life email and password and only ever sees their own household.

## Connect it in Claude

1. On a computer or in a phone's browser, open claude.ai and sign in.
2. Go to **Customize > Connectors** (in older layouts, **Settings > Connectors**).
3. Click **Add custom connector**.
4. Name: `Shelf Life`. Remote MCP server URL: `https://sl.mind-clear.com/api/mcp` (exactly, with `/api/mcp` on the end). Leave the advanced settings alone. (The old address, `https://shelflife-livid.vercel.app/api/mcp`, still works for anyone already connected with it.)
5. Click **Add**, then **Connect**.
6. A Shelf Life page opens. Sign in with your Shelf Life email and password (or tap **Allow** if that browser is already signed in to Shelf Life).
7. Back in Claude, the connector shows as connected. It also works in the Claude app on Android once it's added.

In a chat, the **+** button > **Connectors** turns it on or off for that chat. To disconnect, remove it under **Customize > Connectors**. Changing your Shelf Life password also disconnects it everywhere.

The Free plan allows one custom connector.

## What Claude can do

| Tool | What it does |
| - | - |
| `get_week_plan` | The week's plan (Sunday to Saturday) with meal ids, and today's date |
| `plan_meal` | Add a saved recipe or a typed meal to a day (after what's already there) |
| `remove_planned_meal` | Take one meal off a day |
| `move_planned_meal` | Move one meal to another day |
| `search_recipes` | Find recipes by title, or list favorites, Zero Effort or Kid's Choice |
| `get_recipe` | A recipe's ingredients, steps, servings and link |
| `add_recipe_from_link` | Save a recipe from a link (same reader as the Import screen) |
| `add_recipe` | Save a recipe from its parts (pasted, typed, from a photo or a blocked site) |
| `set_recipe_groups` | Mark a recipe favorite, Zero Effort or Kid's Choice |
| `get_grocery_list` | The list by store and section, built from the plan, staples and added items |
| `add_to_grocery_list` | Add one-off items to a week's list |
| `update_grocery_items` | Mark list items bought, "have it", or needed again |
| `list_household_supplies` | Tracked supplies, which are on the list and which are probably due |
| `mark_running_low` | Put a supply on this week's list (and start tracking it) |
| `list_week_templates` | Saved week templates |
| `load_week_template` | Put a template's meals into a week (fill empty days, or replace the week) |

Nothing can delete a recipe, a staple or a store from here; those stay in the app.

## How sign-in works

OAuth 2.1 with PKCE, as Claude's connectors expect:

- `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server` describe the server (served by `src/app/api/oauth/metadata`).
- Claude identifies itself with its client metadata document (CIMD) or registers at `/api/oauth/register` (DCR).
- `/api/oauth/authorize` is the sign-in page. `/api/oauth/token` hands out tokens (1 hour) and refresh tokens (90 days).
- Codes are only ever sent back to `claude.ai`, `claude.com` or `localhost`. Set `SHELFLIFE_MCP_REDIRECT_HOSTS` (comma separated hosts) to allow another assistant later.

Nothing is stored in the database. Client ids, codes and tokens are signed with a key taken from `SHELFLIFE_MCP_SECRET`, or from `DATABASE_URL` when that isn't set. Changing that value signs everyone out of the connector. Because tokens aren't stored, one connection can't be cut off by itself from the server side; removing the connector in Claude, or changing the Shelf Life password, ends it.

## Try it with Claude Code

```
claude mcp add --transport http shelf-life https://sl.mind-clear.com/api/mcp
```

Then run `/mcp` in Claude Code and pick **Authenticate**.
