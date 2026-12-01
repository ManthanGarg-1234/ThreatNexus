CREATE TYPE "outbox_event_status" AS ENUM (
    'PENDING',
    'PROCESSING',
    'PUBLISHED',
    'DEAD'
);

CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "event_type" VARCHAR(160) NOT NULL,
    "aggregate_type" VARCHAR(100) NOT NULL,
    "aggregate_id" VARCHAR(200) NOT NULL,
    "payload" JSONB NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "available_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "outbox_event_status" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_at" TIMESTAMPTZ(6),
    "locked_by" VARCHAR(100),
    "published_at" TIMESTAMPTZ(6),
    "last_error" VARCHAR(2000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "outbox_events_attempts_nonnegative_check" CHECK ("attempts" >= 0)
);

CREATE INDEX "outbox_events_dispatch_idx"
    ON "outbox_events" ("status", "available_at", "created_at");

CREATE INDEX "outbox_events_aggregate_idx"
    ON "outbox_events" ("aggregate_type", "aggregate_id", "occurred_at");
