alter table products add column if not exists member_price numeric(12, 2);
--> statement-breakpoint
alter table products add column if not exists goal_tags jsonb not null default '[]'::jsonb;
--> statement-breakpoint
alter table products add column if not exists food_type text not null default 'na';
--> statement-breakpoint
alter table products add column if not exists servings_per_container numeric(8, 2);
--> statement-breakpoint
alter table products add column if not exists key_info text;
--> statement-breakpoint
alter table products add column if not exists is_best_seller boolean not null default false;
--> statement-breakpoint
alter table products add column if not exists is_authentic boolean not null default false;
--> statement-breakpoint
alter table products add column if not exists is_combo boolean not null default false;
--> statement-breakpoint
alter table products add column if not exists verify_url text;
