-- =====================================================================
-- PROJECT PHOENIX — VEE'S SCHEMA (DRAFT / LIVING DOCUMENT)
-- =====================================================================
-- Purpose: The Phoenix Tether tracks the "weather" of a child's inner
-- life without ever leaking the diary. Parents see atmospheric pressure,
-- not sentences. This file is the working blueprint — review it in The
-- Room with Vee, Irony, and Kaleb before it becomes a real migration.
--
-- Three Commandments enforced at the schema level:
--   1. Never Gaslight       -> raw child rows are immutable once written
--   2. Zero-Narc Protocol   -> parents read weather_reports, NEVER raw
--   3. Adaptive Resonance   -> age_band on every child_profile row
-- =====================================================================

-- ---------------------------------------------------------------------
-- ENUMS
-- ---------------------------------------------------------------------
CREATE TYPE age_band       AS ENUM ('under_10', 'tween', 'teen', 'parent_bridge');
CREATE TYPE valence        AS ENUM ('safe', 'tender', 'tense', 'fog', 'red');
CREATE TYPE weather_level  AS ENUM ('clear', 'partly_cloudy', 'overcast', 'storm_warning', 'red_zone');
CREATE TYPE guardian_role  AS ENUM ('parent', 'co_parent', 'trusted_adult');

-- ---------------------------------------------------------------------
-- CHILD PROFILES  (owned by the child; guardian gets weather-only view)
-- ---------------------------------------------------------------------
CREATE TABLE public.child_profiles (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name    text NOT NULL,
  age_band        age_band NOT NULL,
  guardian_id     uuid REFERENCES auth.users(id),   -- the tether, not an owner
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- CHAT MEMORIES  (raw — child-only; parent NEVER sees this table)
-- ---------------------------------------------------------------------
CREATE TABLE public.chat_memories (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id          uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  content           text NOT NULL,                    -- the actual words
  themes            text[] DEFAULT '{}',              -- ['isolation','conflict-w-parent']
  resonance         smallint CHECK (resonance BETWEEN -5 AND 5),
  worry_score       smallint CHECK (worry_score BETWEEN 0 AND 10),
  valence           valence NOT NULL DEFAULT 'safe',
  sentiment_vector  real[],                           -- 8-dim: joy/fear/anger/shame/hope/loneliness/pride/numb
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_memories_child_time_idx ON public.chat_memories (child_id, created_at DESC);

-- ---------------------------------------------------------------------
-- MOOD CHECK-INS  (lightweight daily pulse from the child)
-- ---------------------------------------------------------------------
CREATE TABLE public.mood_checkins (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id      uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  mood_score    smallint NOT NULL CHECK (mood_score BETWEEN 1 AND 10),
  energy_score  smallint CHECK (energy_score BETWEEN 1 AND 10),
  note          text,                                 -- optional, child-only
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mood_checkins_child_time_idx ON public.mood_checkins (child_id, created_at DESC);

-- ---------------------------------------------------------------------
-- CONTEXT DEPTH  (Vee's bridge: which memories caused which mood shift)
-- Lets us answer: "Tuesday's fact -> Friday's crash?"
-- ---------------------------------------------------------------------
CREATE TABLE public.context_depth (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id       uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  memory_id      uuid NOT NULL REFERENCES public.chat_memories(id) ON DELETE CASCADE,
  checkin_id     uuid NOT NULL REFERENCES public.mood_checkins(id) ON DELETE CASCADE,
  lag_hours      integer NOT NULL,                   -- time between memory and mood shift
  link_strength  real CHECK (link_strength BETWEEN 0 AND 1),
  reasoning      text,                               -- Vee's short private note
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (memory_id, checkin_id)
);

-- ---------------------------------------------------------------------
-- CHILD INSIGHTS  (rolling analysis; input to weather_reports)
-- ---------------------------------------------------------------------
CREATE TABLE public.child_insights (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id            uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  window_start        timestamptz NOT NULL,
  window_end          timestamptz NOT NULL,
  sentiment_trend     real,                          -- slope of resonance over window (-1..+1)
  worry_trend         real,                          -- slope of worry_score
  dominant_themes     text[] DEFAULT '{}',
  dominant_valence    valence,
  storm_probability   real CHECK (storm_probability BETWEEN 0 AND 1),
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX child_insights_child_time_idx ON public.child_insights (child_id, window_end DESC);

-- ---------------------------------------------------------------------
-- WEATHER REPORTS  (THE ONLY thing a guardian ever reads)
-- Zero-Narc: no content, no themes verbatim, no direct quotes.
-- ---------------------------------------------------------------------
CREATE TABLE public.weather_reports (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id       uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  guardian_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  level          weather_level NOT NULL,
  headline       text NOT NULL,                     -- "Pressure rising since Tuesday"
  guidance       text,                              -- "Offer presence, not questions tonight"
  acknowledged   boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX weather_reports_guardian_idx ON public.weather_reports (guardian_id, created_at DESC);

-- ---------------------------------------------------------------------
-- SOS EVENTS  (child-triggered; guardian gets an immediate ping)
-- ---------------------------------------------------------------------
CREATE TABLE public.sos_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id     uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  triggered_at timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz
);

-- =====================================================================
-- RLS SKETCH  (to be finalized when we enable Lovable Cloud)
-- =====================================================================
-- child_profiles      : child reads/updates own row; guardian reads only display_name + age_band
-- chat_memories       : child ONLY. Guardian has zero SELECT. No exceptions.
-- mood_checkins       : child ONLY.
-- context_depth       : server-role write; child read-only; guardian NONE.
-- child_insights      : server-role write; child read-only; guardian NONE.
-- weather_reports     : guardian read; server-role write; child read (transparency).
-- sos_events          : child insert; guardian read.
--
-- Rule of thumb: if a table contains WORDS the child wrote, the guardian
-- role must have NO policy that returns rows from it. Ever.
-- =====================================================================