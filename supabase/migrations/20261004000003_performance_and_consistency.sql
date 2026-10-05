-- 20261004000003_performance_and_consistency.sql
-- Performance Indexes, Safe Doctor-Patient Authorization, and Realtime Publications

-- 1. High-Performance Partial & Compound Indexes
CREATE INDEX IF NOT EXISTS idx_appointment_requests_doctor_status 
  ON public.appointment_requests(doctor_id, status);

CREATE INDEX IF NOT EXISTS idx_vitals_user_recorded 
  ON public.vitals(user_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_medications_user_active 
  ON public.medications(user_id) 
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_perf 
  ON public.notifications(user_id, created_at DESC) 
  WHERE is_read = false;

CREATE INDEX IF NOT EXISTS idx_reports_user_type_date 
  ON public.reports(user_id, report_type, report_date DESC);

-- 2. Doctor Consultation Authorization Policy
-- Allows doctors to view appointments booked directly with them
CREATE POLICY "Doctors can view appointments assigned to them" ON public.appointment_requests
  FOR SELECT USING (
    doctor_id IN (
      SELECT id FROM public.doctors WHERE id = appointment_requests.doctor_id
    ) AND (
      auth.uid() = user_id OR 
      public.has_role(auth.uid(), 'doctor') OR 
      public.has_role(auth.uid(), 'admin')
    )
  );

-- 3. Publication Verification for Realtime
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.appointment_requests;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN undefined_object THEN null;
END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN undefined_object THEN null;
END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.vitals;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN undefined_object THEN null;
END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.medications;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN undefined_object THEN null;
END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.symptoms;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN undefined_object THEN null;
END $$;
