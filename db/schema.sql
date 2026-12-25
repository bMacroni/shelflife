-- Shelf Life database schema (Postgres, made for Neon).
-- Run once against an empty database:  npm run db:setup
-- Every table is scoped to a household; the app adds "where household_id = …" to every query.

create table if not exists app_user (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists session (
  token_hash text primary key, -- sha256 of the cookie value; the raw token is never stored
  user_id uuid not null references app_user on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists session_user_idx on session (user_id);

create table if not exists household (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  week_start_day smallint not null default 0, -- 0 = Sunday
  time_zone text not null default 'America/Chicago',
  invite_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);

create table if not exists member (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  user_id uuid not null unique references app_user on delete cascade, -- one household per person in v1
  display_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists store (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  name text not null,
  sort smallint not null default 0,
  is_either boolean not null default false, -- the "fine at both stores" bucket
  unique (household_id, name)
);

create table if not exists section (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  name text not null,
  unique (household_id, name)
);

create table if not exists store_section_order (
  store_id uuid not null references store on delete cascade,
  section_id uuid not null references section on delete cascade,
  position smallint not null,
  primary key (store_id, section_id)
);

-- Household item memory: one row per distinct grocery item.
create table if not exists item (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  name text not null,
  normalized_name text not null,
  store_id uuid references store on delete set null,
  section_id uuid references section on delete set null, -- null = Unsorted
  source text not null default 'memory' check (source in ('memory', 'catalog', 'ai', 'unsorted')),
  confirmed boolean not null default true, -- false shows the "guessed" dot
  created_at timestamptz not null default now(),
  unique (household_id, normalized_name)
);

-- Household supplies (diapers, wipes, dish soap): bought when they run low, not every week.
-- How long each lasts is learned from the weeks it was checked off on the list.
alter table item add column if not exists household_supply boolean not null default false;
-- "Not yet" on a "probably due" suggestion hides it until this list week.
alter table item add column if not exists supply_snoozed_until date;

create table if not exists recipe (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  title text not null,
  source_url text,
  image_url text,
  servings smallint,
  prep_min smallint,
  cook_min smallint,
  steps jsonb not null default '[]'::jsonb, -- [{ "section": string|null, "text": string }]
  import_method text not null default 'manual' check (import_method in ('jsonld', 'microdata', 'ai', 'manual', 'link_only')),
  needs_review boolean not null default false,
  favorite boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, source_url)
);

-- Zero Effort: the family's low energy dinners, kept together on the Recipes tab and the day picker.
alter table recipe add column if not exists zero_effort boolean not null default false;

-- Kid's Choice: meals the kids like and eat, kept together on the Recipes tab and the day picker.
alter table recipe add column if not exists kids_choice boolean not null default false;

create table if not exists recipe_ingredient (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references recipe on delete cascade,
  position smallint not null,
  original_text text not null,
  quantity double precision,
  unit text,
  item_id uuid references item on delete set null,
  note text
);
-- Turned off on the recipe: stays off the shopping list (still shown on the recipe to cook from).
alter table recipe_ingredient add column if not exists skip boolean not null default false;
create index if not exists recipe_ingredient_recipe_idx on recipe_ingredient (recipe_id);

create table if not exists planned_meal (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  date date not null,
  recipe_id uuid references recipe on delete set null,
  free_text text,
  servings smallint,
  position smallint not null default 0, -- order within the day; a day can hold several recipes or items
  updated_at timestamptz not null default now(),
  check (recipe_id is not null or free_text is not null)
);
-- Databases made before a day could hold several meals: drop the old one-per-day rule and add the order column.
alter table planned_meal drop constraint if exists planned_meal_household_id_date_key;
alter table planned_meal add column if not exists position smallint not null default 0;
create index if not exists planned_meal_day_idx on planned_meal (household_id, date, position);

create table if not exists staple (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  item_id uuid not null references item on delete cascade,
  quantity double precision,
  unit text,
  active boolean not null default true,
  paused_until date,
  every_n_weeks smallint not null default 1,
  start_week date not null default current_date, -- anchors "every other week"
  unique (household_id, item_id)
);

create table if not exists grocery_list (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  week_start date not null, -- a Sunday
  unique (household_id, week_start)
);

create table if not exists list_item (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references grocery_list on delete cascade,
  item_id uuid not null references item on delete cascade,
  store_id uuid references store on delete set null, -- copied from item at build time
  section_id uuid references section on delete set null,
  quantity_text text not null default '',
  origin text not null check (origin in ('recipe', 'staple', 'one_off')),
  checked boolean not null default false,
  checked_by uuid references app_user on delete set null,
  have_it boolean not null default false, -- also used for "skip this staple this week"
  sources jsonb not null default '[]'::jsonb, -- planned_meal ids
  updated_at timestamptz not null default now(),
  unique (list_id, item_id)
);

-- Week templates: a named week of meals (Sunday to Saturday) to load into any week.
create table if not exists week_template (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists week_template_household_idx on week_template (household_id);

create table if not exists week_template_meal (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references week_template on delete cascade,
  day smallint not null check (day between 0 and 6), -- 0 = Sunday
  recipe_id uuid references recipe on delete cascade, -- a deleted recipe leaves the template
  free_text text,
  servings smallint,
  position smallint not null default 0, -- order within the day
  check (recipe_id is not null or free_text is not null)
);
create index if not exists week_template_meal_template_idx on week_template_meal (template_id, day, position);

-- Receipts: a photo of each store's receipt is read into lines, so Shelf Life remembers what things cost.
-- The photo itself is not kept, only what was read from it.
create table if not exists receipt (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references household on delete cascade,
  store_id uuid references store on delete set null,
  purchased_on date not null,
  total_cents integer, -- as printed on the receipt, tax included
  tax_cents integer,
  reviewed boolean not null default false, -- someone has looked over what was read
  created_by uuid references app_user on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists receipt_household_idx on receipt (household_id, purchased_on desc);

create table if not exists receipt_line (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references receipt on delete cascade,
  position smallint not null,
  text text not null, -- the line as printed, like "GRND BEEF 80/20"
  price_cents integer not null, -- what the line cost, after any discount on it
  count smallint not null default 1, -- "2 @ 1.29" is a count of 2
  name text, -- plain grocery name, like "Ground beef"; null = not tracked (bags, deposits)
  item_id uuid references item on delete set null -- the household item that name is, once matched
);
create index if not exists receipt_line_receipt_idx on receipt_line (receipt_id, position);
create index if not exists receipt_line_item_idx on receipt_line (item_id);
