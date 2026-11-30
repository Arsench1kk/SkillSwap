CREATE TYPE "public"."mentor_city" AS ENUM('almaty', 'astana');--> statement-breakpoint
CREATE TYPE "public"."mentor_profile_publication" AS ENUM('hidden', 'published', 'restricted');--> statement-breakpoint
ALTER TABLE "mentor_profiles" ADD COLUMN "public_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "mentor_profiles" ADD COLUMN "city" "mentor_city";--> statement-breakpoint
ALTER TABLE "mentor_profiles" ADD COLUMN "publication" "mentor_profile_publication" DEFAULT 'hidden' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "mentor_profiles_public_id_unique" ON "mentor_profiles" USING btree ("public_id");--> statement-breakpoint
ALTER TABLE "mentor_profiles" ADD CONSTRAINT "mentor_profiles_published_fields" CHECK ("mentor_profiles"."publication" <> 'published' OR ("mentor_profiles"."city" IS NOT NULL AND "mentor_profiles"."display_name" IS NOT NULL AND btrim("mentor_profiles"."display_name") <> '' AND "mentor_profiles"."student_status_verified" IS TRUE));