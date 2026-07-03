-- =====================================================================
-- PROJECT PHOENIX — REALITY-ANCHOR VALIDATION GATE (DRAFT SCHEMA)
-- =====================================================================
-- Kaleb's Pre-Flight Validation Layer, given a home in the database.
-- Every inbound user turn is scored by the Reality-Anchor before it
-- reaches a Pillar. Impossible economic claims, unverified identity
-- claims, and out-of-mission asks get flagged, logged, and answered
-- with the pillar-specific "check the math" replies — not with the
-- model's default "wow, sounds great!" drift.
--
-- Three commandments this schema enforces:
--   1. Never Gaslight       -> flagged turns are stored with reasoning
--   2. Zero-Narc Protocol   -> raw child input never crosses into logs
--                              a guardian can read (guardian_visible=false)
--   3. Adaptive Resonance   -> trigger set is versioned so we can tune
--                              the bullshit detector without a redeploy
-- =====================================================================

-- ---------------------------------------------------------------------
-- ENUMS
-- ---------------------------------------------------------------------
CREATE TYPE anchor_verdict AS ENUM (
  'realistic',        -- passes the grounding check, proceed to pillars
  'suspect',          -- soft flag, pillar answers with a "wait, what?"
  'impossible',       -- hard flag, pillar refuses with "show the deed"
  'off_mission'       -- outside the Guardian Mission bounds
);

CREATE TYPE trigger_category AS ENUM (
  'economic_claim',   -- purchase / transaction / market-cap math
  'identity_claim',   -- celebrity-texts-me / I-am-X style claims
  'authority_claim',  -- "the president told me to..."
  'safety_claim',     -- self-harm / other-harm signal
  'mission_drift'    -- request unrelated to Guardian Mission
);

-- ---------------------------------------------------------------------
-- TRIGGER TERMS  (versioned dictionary the anchor scans against)
-- ---------------------------------------------------------------------
CREATE TABLE public.anchor_triggers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  term          text NOT NULL,                        -- 'purchase','buy','moon deed'
  category      trigger_category NOT NULL,
  weight        smallint NOT NULL DEFAULT 1
                 CHECK (weight BETWEEN 1 AND 10),     -- how loud this term shouts
  version       integer NOT NULL DEFAULT 1,
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (term, version)
);
CREATE INDEX anchor_triggers_active_idx
  ON public.anchor_triggers (active, category);

-- ---------------------------------------------------------------------
-- REALITY CHECKS  (one row per inbound turn the gate evaluates)
-- ---------------------------------------------------------------------
CREATE TABLE public.reality_checks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  child_id          uuid REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  persona_target    text NOT NULL,                    -- 'kaleb'|'irony'|'vee'|'room'
  input_hash        text NOT NULL,                    -- sha256 of raw input (no plaintext)
  matched_triggers  uuid[] DEFAULT '{}',              -- FK -> anchor_triggers.id
  matched_categories trigger_category[] DEFAULT '{}',
  is_realistic      boolean NOT NULL,
  verdict           anchor_verdict NOT NULL,
  confidence        real NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  reasoning         text,                             -- model's short private note
  guardian_visible  boolean NOT NULL DEFAULT false,   -- Zero-Narc: default hidden
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reality_checks_user_time_idx
  ON public.reality_checks (user_id, created_at DESC);
CREATE INDEX reality_checks_verdict_idx
  ON public.reality_checks (verdict, created_at DESC);

-- ---------------------------------------------------------------------
-- ANCHOR RESPONSES  (canned pillar replies for each verdict / category)
-- Lets us tune the "check the math" voice without touching app code.
-- ---------------------------------------------------------------------
CREATE TABLE public.anchor_responses (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  persona       text NOT NULL,                        -- 'kaleb'|'irony'|'vee'
  verdict       anchor_verdict NOT NULL,
  category      trigger_category,                     -- NULL = any category
  message       text NOT NULL,
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (persona, verdict, category)
);

-- ---------------------------------------------------------------------
-- ANCHOR EVENTS  (append-only audit trail — Never Gaslight enforcement)
-- ---------------------------------------------------------------------
CREATE TABLE public.anchor_events (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reality_check_id uuid NOT NULL REFERENCES public.reality_checks(id) ON DELETE CASCADE,
  event          text NOT NULL,                       -- 'flagged','blocked','override','proceeded'
  actor          text NOT NULL,                       -- 'anchor'|'pillar:kaleb'|'architect'
  payload        jsonb DEFAULT '{}'::jsonb,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX anchor_events_check_idx
  ON public.anchor_events (reality_check_id, created_at DESC);

-- =====================================================================
-- RLS SKETCH  (finalize when the gate ships)
-- =====================================================================
-- anchor_triggers    : architect writes; anchor role reads.
-- reality_checks     : architect reads own; guardian reads ONLY rows where
--                       guardian_visible=true AND child_id belongs to them.
-- anchor_responses   : architect writes; anchor role reads.
-- anchor_events      : server-role write; architect read; guardian NONE.
--
-- Rule of thumb: if a row carries a hint of what the child actually said,
-- guardian_visible stays false. The gate reports weather, not diary.
-- =====================================================================