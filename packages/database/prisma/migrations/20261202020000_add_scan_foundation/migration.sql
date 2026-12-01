CREATE TYPE "scan_status" AS ENUM (
    'PENDING',
    'QUEUED',
    'PROCESSING',
    'COMPLETED',
    'FAILED'
);

CREATE TABLE "scans" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "owner_id" UUID NOT NULL,
    "submitted_url" VARCHAR(2048) NOT NULL,
    "normalized_url" VARCHAR(2048) NOT NULL,
    "status" "scan_status" NOT NULL DEFAULT 'PENDING',
    "processing_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "failure_message" VARCHAR(2000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "scans_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "scans_owner_id_fkey"
        FOREIGN KEY ("owner_id") REFERENCES "users" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "scans_submitted_url_check"
        CHECK (length(btrim("submitted_url")) BETWEEN 1 AND 2048),
    CONSTRAINT "scans_normalized_url_check"
        CHECK (length(btrim("normalized_url")) BETWEEN 1 AND 2048),
    CONSTRAINT "scans_processing_timestamp_check"
        CHECK ("status" <> 'PROCESSING' OR "processing_at" IS NOT NULL),
    CONSTRAINT "scans_completion_timestamp_check"
        CHECK ("status" <> 'COMPLETED' OR "completed_at" IS NOT NULL),
    CONSTRAINT "scans_failure_message_check"
        CHECK ("status" <> 'FAILED' OR "failure_message" IS NOT NULL)
);

CREATE INDEX "scans_owner_created_idx" ON "scans" ("owner_id", "created_at");
CREATE INDEX "scans_status_created_idx" ON "scans" ("status", "created_at");
CREATE INDEX "scans_owner_status_created_idx" ON "scans" ("owner_id", "status", "created_at");
