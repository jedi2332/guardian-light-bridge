
-- =====================================================================
-- PROJECT PHOENIX — LIVE MIGRATION (Phoenix Tether + Reality Anchor)
-- =====================================================================

-- ENUMS ---------------------------------------------------------------
CREATE TYPE public.age_band       AS ENUM ('under_10', 'tween', 'teen', 'parent_bridge');
CREATE TYPE public.valence        AS ENUM ('safe', 'tender', 'tense', 'fog', 'red');
CREATE TYPE public.weather_level  AS ENUM ('clear', 'partly_cloudy', 'overcast', 'storm_warning', 'red_zone');
CREATE TYPE public.guardian_role  AS ENUM ('parent', 'co_parent', 'trusted_adult');
CREATE TYPE public.anchor_verdict AS ENUM ('realistic', 'suspect', 'impossible', 'off_mission');
CREATE TYPE public.trigger_category AS ENUM ('economic_claim','identity_claim','authority_claim','safety_claim','mission_drift');

-- ---------------------------------------------------------------------
-- CHILD PROFILES
-- ---------------------------------------------------------------------
CREATE TABLE public.child_profiles (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  age_band     public.age_band NOT NULL,
  guardian_id  uuid REFERENCES auth.users(id),
  created_at   timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.child_profiles TO authenticated;
GRANT ALL ON public.child_profiles TO service_role;
ALTER TABLE public.child_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "child manages own profile"
  ON public.child_profiles FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "guardian reads tethered child"
  ON public.child_profiles FOR SELECT
  USING (auth.uid() = guardian_id);

-- ---------------------------------------------------------------------
-- CHAT MEMORIES  (child-only; guardian has ZERO policies)
-- ---------------------------------------------------------------------
CREATE TABLE public.chat_memories (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id         uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  content          text NOT NULL,
  themes           text[] DEFAULT '{}',
  resonance        smallint CHECK (resonance BETWEEN -5 AND 5),
  worry_score      smallint CHECK (worry_score BETWEEN 0 AND 10),
  valence          public.valence NOT NULL DEFAULT 'safe',
  sentiment_vector real[],
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chat_memories_child_time_idx ON public.chat_memories (child_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_memories TO authenticated;
GRANT ALL ON public.chat_memories TO service_role;
ALTER TABLE public.chat_memories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "child owns memories"
  ON public.chat_memories FOR ALL
  USING (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = chat_memories.child_id AND cp.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = chat_memories.child_id AND cp.user_id = auth.uid()));

-- ---------------------------------------------------------------------
-- MOOD CHECK-INS  (child-only)
-- ---------------------------------------------------------------------
CREATE TABLE public.mood_checkins (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id     uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  mood_score   smallint NOT NULL CHECK (mood_score BETWEEN 1 AND 10),
  energy_score smallint CHECK (energy_score BETWEEN 1 AND 10),
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mood_checkins_child_time_idx ON public.mood_checkins (child_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mood_checkins TO authenticated;
GRANT ALL ON public.mood_checkins TO service_role;
ALTER TABLE public.mood_checkins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "child owns checkins"
  ON public.mood_checkins FOR ALL
  USING (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = mood_checkins.child_id AND cp.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = mood_checkins.child_id AND cp.user_id = auth.uid()));

-- ---------------------------------------------------------------------
-- CONTEXT DEPTH  (server-role write; child read; guardian none)
-- ---------------------------------------------------------------------
CREATE TABLE public.context_depth (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id      uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  memory_id     uuid NOT NULL REFERENCES public.chat_memories(id) ON DELETE CASCADE,
  checkin_id    uuid NOT NULL REFERENCES public.mood_checkins(id) ON DELETE CASCADE,
  lag_hours     integer NOT NULL,
  link_strength real CHECK (link_strength BETWEEN 0 AND 1),
  reasoning     text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (memory_id, checkin_id)
);
GRANT SELECT ON public.context_depth TO authenticated;
GRANT ALL ON public.context_depth TO service_role;
ALTER TABLE public.context_depth ENABLE ROW LEVEL SECURITY;
CREATE POLICY "child reads own context"
  ON public.context_depth FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = context_depth.child_id AND cp.user_id = auth.uid()));

-- ---------------------------------------------------------------------
-- CHILD INSIGHTS
-- ---------------------------------------------------------------------
CREATE TABLE public.child_insights (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id          uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  window_start      timestamptz NOT NULL,
  window_end        timestamptz NOT NULL,
  sentiment_trend   real,
  worry_trend       real,
  dominant_themes   text[] DEFAULT '{}',
  dominant_valence  public.valence,
  storm_probability real CHECK (storm_probability BETWEEN 0 AND 1),
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX child_insights_child_time_idx ON public.child_insights (child_id, window_end DESC);
GRANT SELECT ON public.child_insights TO authenticated;
GRANT ALL ON public.child_insights TO service_role;
ALTER TABLE public.child_insights ENABLE ROW LEVEL SECURITY;
CREATE POLICY "child reads own insights"
  ON public.child_insights FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = child_insights.child_id AND cp.user_id = auth.uid()));

-- ---------------------------------------------------------------------
-- WEATHER REPORTS  (guardian reads; child reads own for transparency)
-- ---------------------------------------------------------------------
CREATE TABLE public.weather_reports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id     uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  guardian_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  level        public.weather_level NOT NULL,
  headline     text NOT NULL,
  guidance     text,
  acknowledged boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX weather_reports_guardian_idx ON public.weather_reports (guardian_id, created_at DESC);
GRANT SELECT, UPDATE ON public.weather_reports TO authenticated;
GRANT ALL ON public.weather_reports TO service_role;
ALTER TABLE public.weather_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "guardian reads own weather"
  ON public.weather_reports FOR SELECT
  USING (auth.uid() = guardian_id);
CREATE POLICY "child reads own weather"
  ON public.weather_reports FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = weather_reports.child_id AND cp.user_id = auth.uid()));
CREATE POLICY "guardian acknowledges weather"
  ON public.weather_reports FOR UPDATE
  USING (auth.uid() = guardian_id) WITH CHECK (auth.uid() = guardian_id);

-- ---------------------------------------------------------------------
-- SOS EVENTS
-- ---------------------------------------------------------------------
CREATE TABLE public.sos_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id     uuid NOT NULL REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  triggered_at timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz
);
GRANT SELECT, INSERT, UPDATE ON public.sos_events TO authenticated;
GRANT ALL ON public.sos_events TO service_role;
ALTER TABLE public.sos_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "child triggers sos"
  ON public.sos_events FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = sos_events.child_id AND cp.user_id = auth.uid()));
CREATE POLICY "child reads own sos"
  ON public.sos_events FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = sos_events.child_id AND cp.user_id = auth.uid()));
CREATE POLICY "guardian reads tethered sos"
  ON public.sos_events FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = sos_events.child_id AND cp.guardian_id = auth.uid()));
CREATE POLICY "guardian resolves sos"
  ON public.sos_events FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = sos_events.child_id AND cp.guardian_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.child_profiles cp WHERE cp.id = sos_events.child_id AND cp.guardian_id = auth.uid()));

-- =====================================================================
-- REALITY ANCHOR
-- =====================================================================

CREATE TABLE public.anchor_triggers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  term       text NOT NULL,
  category   public.trigger_category NOT NULL,
  weight     smallint NOT NULL DEFAULT 1 CHECK (weight BETWEEN 1 AND 10),
  version    integer NOT NULL DEFAULT 1,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (term, version)
);
CREATE INDEX anchor_triggers_active_idx ON public.anchor_triggers (active, category);
GRANT SELECT ON public.anchor_triggers TO authenticated;
GRANT ALL ON public.anchor_triggers TO service_role;
ALTER TABLE public.anchor_triggers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed-in reads triggers"
  ON public.anchor_triggers FOR SELECT TO authenticated USING (true);

CREATE TABLE public.reality_checks (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  child_id           uuid REFERENCES public.child_profiles(id) ON DELETE CASCADE,
  persona_target     text NOT NULL,
  input_hash         text NOT NULL,
  matched_triggers   uuid[] DEFAULT '{}',
  matched_categories public.trigger_category[] DEFAULT '{}',
  is_realistic       boolean NOT NULL,
  verdict            public.anchor_verdict NOT NULL,
  confidence         real NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  reasoning          text,
  guardian_visible   boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reality_checks_user_time_idx ON public.reality_checks (user_id, created_at DESC);
CREATE INDEX reality_checks_verdict_idx   ON public.reality_checks (verdict, created_at DESC);
GRANT SELECT ON public.reality_checks TO authenticated;
GRANT ALL ON public.reality_checks TO service_role;
ALTER TABLE public.reality_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads own reality checks"
  ON public.reality_checks FOR SELECT
  USING (auth.uid() = user_id);

CREATE TABLE public.anchor_responses (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  persona    text NOT NULL,
  verdict    public.anchor_verdict NOT NULL,
  category   public.trigger_category,
  message    text NOT NULL,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (persona, verdict, category)
);
GRANT SELECT ON public.anchor_responses TO authenticated;
GRANT ALL ON public.anchor_responses TO service_role;
ALTER TABLE public.anchor_responses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed-in reads responses"
  ON public.anchor_responses FOR SELECT TO authenticated USING (true);

CREATE TABLE public.anchor_events (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reality_check_id uuid NOT NULL REFERENCES public.reality_checks(id) ON DELETE CASCADE,
  event            text NOT NULL,
  actor            text NOT NULL,
  payload          jsonb DEFAULT '{}'::jsonb,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX anchor_events_check_idx ON public.anchor_events (reality_check_id, created_at DESC);
GRANT SELECT ON public.anchor_events TO authenticated;
GRANT ALL ON public.anchor_events TO service_role;
ALTER TABLE public.anchor_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads own anchor events"
  ON public.anchor_events FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.reality_checks rc WHERE rc.id = anchor_events.reality_check_id AND rc.user_id = auth.uid()));
