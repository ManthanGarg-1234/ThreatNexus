CREATE TYPE "account_status" AS ENUM (
    'PENDING',
    'ACTIVE',
    'SUSPENDED',
    'DELETED'
);

CREATE TYPE "application_role" AS ENUM (
    'INDIVIDUAL',
    'ANALYST',
    'ADMIN'
);

CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "email" VARCHAR(320) NOT NULL,
    "email_verified_at" TIMESTAMPTZ(6),
    "status" "account_status" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_email_normalized_check"
        CHECK ("email" = lower(btrim("email"))),
    CONSTRAINT "users_email_length_check"
        CHECK (length("email") BETWEEN 3 AND 320)
);

CREATE UNIQUE INDEX "users_email_key" ON "users" ("email");
CREATE INDEX "users_status_created_idx" ON "users" ("status", "created_at");

CREATE TABLE "credentials" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "password_hash" VARCHAR(512) NOT NULL,
    "password_changed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "credentials_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "credentials_password_hash_nonempty_check"
        CHECK (length(btrim("password_hash")) > 0),
    CONSTRAINT "credentials_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "credentials_user_id_key" ON "credentials" ("user_id");

CREATE TABLE "user_roles" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "role" "application_role" NOT NULL,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "granted_by_user_id" UUID,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_roles_revocation_check"
        CHECK ("revoked_at" IS NULL OR "revoked_at" >= "granted_at"),
    CONSTRAINT "user_roles_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_roles_granted_by_user_id_fkey"
        FOREIGN KEY ("granted_by_user_id") REFERENCES "users" ("id")
        ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "user_roles_user_role_state_idx"
    ON "user_roles" ("user_id", "role", "revoked_at");

CREATE UNIQUE INDEX "user_roles_one_active_role_key"
    ON "user_roles" ("user_id", "role")
    WHERE "revoked_at" IS NULL;
CREATE INDEX "user_roles_role_revoked_idx" ON "user_roles" ("role", "revoked_at");

CREATE TABLE "user_sessions" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "session_token_hash" VARCHAR(128) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "revoke_reason" VARCHAR(120),
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(512),

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_sessions_token_hash_nonempty_check"
        CHECK (length(btrim("session_token_hash")) > 0),
    CONSTRAINT "user_sessions_expiry_check"
        CHECK ("expires_at" > "created_at"),
    CONSTRAINT "user_sessions_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "user_sessions_token_hash_key" ON "user_sessions" ("session_token_hash");
CREATE INDEX "user_sessions_user_active_idx"
    ON "user_sessions" ("user_id", "revoked_at", "expires_at");
CREATE INDEX "user_sessions_expires_idx" ON "user_sessions" ("expires_at");

CREATE TABLE "refresh_token_families" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "session_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "revoke_reason" VARCHAR(120),

    CONSTRAINT "refresh_token_families_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "refresh_token_families_expiry_check"
        CHECK ("expires_at" > "created_at"),
    CONSTRAINT "refresh_token_families_session_id_fkey"
        FOREIGN KEY ("session_id") REFERENCES "user_sessions" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "refresh_token_families_session_id_key"
    ON "refresh_token_families" ("session_id");
CREATE INDEX "refresh_token_families_expiry_idx"
    ON "refresh_token_families" ("expires_at", "revoked_at");

CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "family_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "refresh_tokens_token_hash_nonempty_check"
        CHECK (length(btrim("token_hash")) > 0),
    CONSTRAINT "refresh_tokens_expiry_check"
        CHECK ("expires_at" > "created_at"),
    CONSTRAINT "refresh_tokens_family_id_fkey"
        FOREIGN KEY ("family_id") REFERENCES "refresh_token_families" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens" ("token_hash");
CREATE INDEX "refresh_tokens_family_state_idx"
    ON "refresh_tokens" ("family_id", "consumed_at", "revoked_at");
CREATE INDEX "refresh_tokens_expires_idx" ON "refresh_tokens" ("expires_at");

CREATE TABLE "email_verifications" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),

    CONSTRAINT "email_verifications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "email_verifications_token_hash_nonempty_check"
        CHECK (length(btrim("token_hash")) > 0),
    CONSTRAINT "email_verifications_expiry_check"
        CHECK ("expires_at" > "created_at"),
    CONSTRAINT "email_verifications_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "email_verifications_token_hash_key"
    ON "email_verifications" ("token_hash");
CREATE INDEX "email_verifications_user_state_idx"
    ON "email_verifications" ("user_id", "consumed_at");
CREATE INDEX "email_verifications_expires_idx"
    ON "email_verifications" ("expires_at");