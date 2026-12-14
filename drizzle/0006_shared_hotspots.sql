CREATE TABLE "information_point" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "information_point_translation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"point_id" uuid NOT NULL,
	"locale" "content_locale" NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hotspot" ADD COLUMN "information_point_id" uuid;--> statement-breakpoint
ALTER TABLE "hotspot" ADD COLUMN "arrival_yaw" double precision;--> statement-breakpoint
ALTER TABLE "hotspot" ADD COLUMN "arrival_pitch" double precision;--> statement-breakpoint
ALTER TABLE "information_point_translation" ADD CONSTRAINT "information_point_translation_point_id_information_point_id_fk" FOREIGN KEY ("point_id") REFERENCES "public"."information_point"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "point_locale_unique" ON "information_point_translation" USING btree ("point_id","locale");--> statement-breakpoint
ALTER TABLE "hotspot" ADD CONSTRAINT "hotspot_information_point_id_information_point_id_fk" FOREIGN KEY ("information_point_id") REFERENCES "public"."information_point"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hotspot_point_idx" ON "hotspot" USING btree ("information_point_id");--> statement-breakpoint
ALTER TABLE "hotspot" ADD CONSTRAINT "hotspot_arrival_check" CHECK (("hotspot"."arrival_yaw" is null and "hotspot"."arrival_pitch" is null) or ("hotspot"."type" = 'navigation' and "hotspot"."arrival_yaw" is not null and "hotspot"."arrival_pitch" is not null and abs("hotspot"."arrival_yaw") <= pi() and abs("hotspot"."arrival_pitch") <= pi()/2));
--> statement-breakpoint
-- Preserve each existing placement separately, even when multiple titles match.
INSERT INTO information_point (id, created_at)
SELECT id, created_at FROM hotspot WHERE type = 'information';
--> statement-breakpoint
INSERT INTO information_point_translation (point_id, locale, title, description)
SELECT t.hotspot_id, t.locale, t.title, t.description
FROM hotspot_translation t JOIN information_point p ON p.id = t.hotspot_id;
--> statement-breakpoint
UPDATE hotspot SET information_point_id = id WHERE type = 'information';
