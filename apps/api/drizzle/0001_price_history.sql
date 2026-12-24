CREATE TYPE "public"."price_granularity" AS ENUM('daily', 'weekly');--> statement-breakpoint
CREATE TABLE "asset_price_corrections" (
	"asset_id" uuid NOT NULL,
	"date" date NOT NULL,
	"close" numeric NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_price_corrections_pkey" PRIMARY KEY("asset_id","date"),
	CONSTRAINT "asset_price_corrections_close_positive" CHECK ("asset_price_corrections"."close" > 0),
	CONSTRAINT "asset_price_corrections_reason_not_blank" CHECK (btrim("asset_price_corrections"."reason") <> '')
);
--> statement-breakpoint
CREATE TABLE "asset_prices" (
	"asset_id" uuid NOT NULL,
	"date" date NOT NULL,
	"close" numeric NOT NULL,
	"granularity" "price_granularity" NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_prices_pkey" PRIMARY KEY("asset_id","date"),
	CONSTRAINT "asset_prices_close_positive" CHECK ("asset_prices"."close" > 0)
);
--> statement-breakpoint
ALTER TABLE "asset_price_corrections" ADD CONSTRAINT "asset_price_corrections_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_prices" ADD CONSTRAINT "asset_prices_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE restrict ON UPDATE no action;