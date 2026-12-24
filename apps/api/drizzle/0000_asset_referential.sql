CREATE TYPE "public"."asset_type" AS ENUM('etf', 'stock', 'fund', 'other');--> statement-breakpoint
CREATE TYPE "public"."provider_symbol_status" AS ENUM('resolved', 'to_verify');--> statement-breakpoint
CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"isin" char(12) NOT NULL,
	"ticker" text NOT NULL,
	"mic" char(4) NOT NULL,
	"currency" char(3) NOT NULL,
	"name" text NOT NULL,
	"type" "asset_type" NOT NULL,
	"provider_symbol" text,
	"provider_symbol_status" "provider_symbol_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assets_isin_mic_unique" UNIQUE("isin","mic"),
	CONSTRAINT "assets_isin_format" CHECK ("assets"."isin" ~ '^[A-Z]{2}[A-Z0-9]{9}[0-9]$'),
	CONSTRAINT "assets_mic_format" CHECK ("assets"."mic" ~ '^[A-Z0-9]{4}$'),
	CONSTRAINT "assets_currency_format" CHECK ("assets"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "assets_resolved_has_symbol" CHECK ("assets"."provider_symbol_status" <> 'resolved' OR "assets"."provider_symbol" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX "assets_provider_symbol_idx" ON "assets" USING btree ("provider_symbol");