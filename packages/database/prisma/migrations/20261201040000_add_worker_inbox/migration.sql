CREATE TYPE "worker_dead_letter_status" AS ENUM (
    'OPEN',
    'REPLAYED',
    'RESOLVED'
);

ALTER TABLE "outbox_events"
    ADD CONSTRAINT "outbox_events_payload_object_check"
        CHECK (jsonb_typeof("payload") = 'object'),
    ADD CONSTRAINT "outbox_events_event_type_version_check"
        CHECK ("event_type" ~ '^[A-Za-z][A-Za-z0-9]*([._-][A-Za-z0-9]+)*\.v[1-9][0-9]*$'),
    ADD CONSTRAINT "outbox_events_aggregate_type_check"
        CHECK ("aggregate_type" ~ '^[A-Za-z][A-Za-z0-9]*([._-][A-Za-z0-9]+)*$'),
    ADD CONSTRAINT "outbox_events_aggregate_id_nonempty_check"
        CHECK (length(btrim("aggregate_id")) > 0),
    ADD CONSTRAINT "outbox_events_lease_state_check"
        CHECK (
            ("status" = 'PROCESSING' AND "locked_at" IS NOT NULL AND "locked_by" IS NOT NULL)
            OR
            ("status" <> 'PROCESSING' AND "locked_at" IS NULL AND "locked_by" IS NULL)
        ),
    ADD CONSTRAINT "outbox_events_published_state_check"
        CHECK (("status" = 'PUBLISHED') = ("published_at" IS NOT NULL));

CREATE TABLE "inbox_events" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "consumer_name" VARCHAR(160) NOT NULL,
    "event_id" UUID NOT NULL,
    "processed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inbox_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "inbox_events_consumer_name_check"
        CHECK ("consumer_name" ~ '^[A-Za-z][A-Za-z0-9]*([._-][A-Za-z0-9]+)*$'),
    CONSTRAINT "inbox_events_consumer_event_key" UNIQUE ("consumer_name", "event_id")
);

CREATE INDEX "inbox_events_processed_at_idx"
    ON "inbox_events" ("processed_at");

CREATE TABLE "worker_dead_letters" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "consumer_name" VARCHAR(160) NOT NULL,
    "event_id" UUID NOT NULL,
    "event_type" VARCHAR(160) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "last_error" VARCHAR(2000) NOT NULL,
    "status" "worker_dead_letter_status" NOT NULL DEFAULT 'OPEN',
    "replay_count" INTEGER NOT NULL DEFAULT 0,
    "last_replayed_by" VARCHAR(200),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "replayed_at" TIMESTAMPTZ(6),
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "worker_dead_letters_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "worker_dead_letters_consumer_name_check"
        CHECK ("consumer_name" ~ '^[A-Za-z][A-Za-z0-9]*([._-][A-Za-z0-9]+)*$'),
    CONSTRAINT "worker_dead_letters_event_type_version_check"
        CHECK ("event_type" ~ '^[A-Za-z][A-Za-z0-9]*([._-][A-Za-z0-9]+)*\.v[1-9][0-9]*$'),
    CONSTRAINT "worker_dead_letters_attempts_check" CHECK ("attempts" > 0),
    CONSTRAINT "worker_dead_letters_replay_count_check" CHECK ("replay_count" >= 0),
    CONSTRAINT "worker_dead_letters_last_error_nonempty_check" CHECK (length(btrim("last_error")) > 0),
    CONSTRAINT "worker_dead_letters_replayed_timestamp_check"
        CHECK ("status" <> 'REPLAYED' OR "replayed_at" IS NOT NULL),
    CONSTRAINT "worker_dead_letters_resolved_timestamp_check"
        CHECK ("status" <> 'RESOLVED' OR "resolved_at" IS NOT NULL),
    CONSTRAINT "worker_dead_letters_consumer_event_key" UNIQUE ("consumer_name", "event_id")
);

CREATE INDEX "worker_dead_letters_status_created_idx"
    ON "worker_dead_letters" ("status", "created_at");
