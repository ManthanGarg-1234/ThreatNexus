CREATE TYPE "finding_severity" AS ENUM (
    'INFORMATIONAL',
    'LOW',
    'MEDIUM',
    'HIGH',
    'CRITICAL'
);

CREATE TYPE "risk_classification" AS ENUM (
    'INSUFFICIENT_DATA',
    'SAFE',
    'LOW',
    'SUSPICIOUS',
    'HIGH',
    'MALICIOUS'
);

ALTER TABLE "scans"
    ADD COLUMN "risk_score" INTEGER,
    ADD COLUMN "confidence" INTEGER,
    ADD COLUMN "risk_class" "risk_classification",
    ADD COLUMN "final_url" VARCHAR(2048),
    ADD CONSTRAINT "scans_risk_score_check"
        CHECK ("risk_score" IS NULL OR ("risk_score" BETWEEN 0 AND 100)),
    ADD CONSTRAINT "scans_confidence_check"
        CHECK ("confidence" IS NULL OR ("confidence" BETWEEN 0 AND 100));

CREATE TABLE "scan_findings" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "scan_id" UUID NOT NULL,
    "rule_id" VARCHAR(100) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "severity" "finding_severity" NOT NULL,
    "evidence_summary" VARCHAR(2000) NOT NULL,
    "evidence" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "scan_findings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "scan_findings_scan_id_fkey"
        FOREIGN KEY ("scan_id") REFERENCES "scans" ("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "scan_findings_evidence_object_check"
        CHECK (jsonb_typeof("evidence") = 'object'),
    CONSTRAINT "scan_findings_rule_id_check"
        CHECK (length(btrim("rule_id")) BETWEEN 1 AND 100),
    CONSTRAINT "scan_findings_scan_rule_key" UNIQUE ("scan_id", "rule_id")
);

CREATE INDEX "scan_findings_scan_created_idx"
    ON "scan_findings" ("scan_id", "created_at");

ALTER TABLE "user_sessions"
    ADD COLUMN "absolute_expires_at" TIMESTAMPTZ(6);
