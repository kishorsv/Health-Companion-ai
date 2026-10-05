-- 20261004000002_add_vitals_medications_symptoms_notifications.sql
-- Health Metrics, Medications, Symptoms, Notifications & Realtime

-- 1. Vitals & Biometrics Table
CREATE TABLE IF NOT EXISTS public.vitals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  metric_type TEXT NOT NULL, -- 'blood_pressure', 'heart_rate', 'blood_glucose', 'weight', 'spo2', 'temperature', 'steps'
  value NUMERIC,
  unit TEXT,
  systolic NUMERIC, -- for blood pressure
  diastolic NUMERIC, -- for blood pressure
  meal_context TEXT, -- 'fasting', 'post_meal', 'bedtime' (for glucose)
  notes TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Medications & Prescriptions Table
CREATE TABLE IF NOT EXISTS public.medications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  doctor_id UUID REFERENCES public.doctors(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  frequency TEXT NOT NULL, -- 'Once daily', 'Twice daily', 'As needed', etc.
  route TEXT DEFAULT 'Oral',
  instructions TEXT,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  reminder_times TIME[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active', -- 'active', 'completed', 'discontinued'
  prescribed_by TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Symptoms Log Table
CREATE TABLE IF NOT EXISTS public.symptoms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  symptom_name TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'moderate', -- 'mild', 'moderate', 'severe'
  onset_date DATE NOT NULL DEFAULT CURRENT_DATE,
  resolved_at TIMESTAMPTZ,
  body_location TEXT,
  triggers TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- 'active', 'improving', 'resolved'
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 4. Real-time Notifications Table
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'system', -- 'appointment', 'medication_reminder', 'vital_alert', 'report_ready', 'system'
  is_read BOOLEAN NOT NULL DEFAULT false,
  link TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Enable RLS
ALTER TABLE public.vitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.symptoms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can manage own vitals" ON public.vitals
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own medications" ON public.medications
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own symptoms" ON public.symptoms
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own notifications" ON public.notifications
  FOR ALL USING (auth.uid() = user_id);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_vitals_user_type_date ON public.vitals(user_id, metric_type, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_medications_user_status ON public.medications(user_id, status);
CREATE INDEX IF NOT EXISTS idx_symptoms_user_status ON public.symptoms(user_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);

-- Enable Realtime for live updates without manual page refreshes
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.appointment_requests;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.vitals;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.medications;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION
  WHEN undefined_object THEN null;
  WHEN duplicate_object THEN null;
END $$;
