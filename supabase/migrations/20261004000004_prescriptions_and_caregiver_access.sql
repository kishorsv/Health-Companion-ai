-- 20261004000004_prescriptions_and_caregiver_access.sql
-- Prescriptions, Caregiver Delegation, and Realtime Publications

-- 1. Prescriptions Table
CREATE TABLE IF NOT EXISTS public.prescriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  doctor_id UUID REFERENCES public.doctors(id) ON DELETE SET NULL,
  doctor_name TEXT NOT NULL,
  diagnosis TEXT,
  medications JSONB NOT NULL DEFAULT '[]'::jsonb, -- Array of items: { name, dosage, frequency, duration, instructions }
  instructions TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- 'active', 'completed', 'discontinued'
  prescribed_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expiry_date DATE,
  file_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Caregiver / Family Access Delegation Table
CREATE TABLE IF NOT EXISTS public.caregiver_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  caregiver_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  relationship TEXT DEFAULT 'caregiver', -- 'parent', 'spouse', 'child', 'caregiver', 'nurse'
  access_level TEXT NOT NULL DEFAULT 'read_only', -- 'read_only', 'manage'
  status TEXT NOT NULL DEFAULT 'active', -- 'pending', 'active', 'revoked'
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE(patient_id, caregiver_id)
);

-- 3. Enable Row Level Security
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caregiver_access ENABLE ROW LEVEL SECURITY;

-- 4. Prescriptions Policies
CREATE POLICY "Patients can view own prescriptions" ON public.prescriptions
  FOR SELECT USING (
    auth.uid() = patient_id OR
    EXISTS (
      SELECT 1 FROM public.caregiver_access
      WHERE patient_id = prescriptions.patient_id
        AND caregiver_id = auth.uid()
        AND status = 'active'
    )
  );

CREATE POLICY "Doctors can view and manage prescriptions for their patients" ON public.prescriptions
  FOR ALL USING (
    doctor_id IN (SELECT id FROM public.doctors) AND (
      auth.uid() = patient_id OR
      public.has_role(auth.uid(), 'doctor') OR
      public.has_role(auth.uid(), 'admin')
    )
  );

CREATE POLICY "Admins can manage all prescriptions" ON public.prescriptions
  FOR ALL USING (public.has_role(auth.uid(), 'admin'));

-- 5. Caregiver Access Policies
CREATE POLICY "Patients can manage their caregiver delegations" ON public.caregiver_access
  FOR ALL USING (auth.uid() = patient_id);

CREATE POLICY "Caregivers can view delegations assigned to them" ON public.caregiver_access
  FOR SELECT USING (auth.uid() = caregiver_id);

-- 6. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_prescriptions_patient_status ON public.prescriptions(patient_id, status, prescribed_date DESC);
CREATE INDEX IF NOT EXISTS idx_prescriptions_doctor ON public.prescriptions(doctor_id);
CREATE INDEX IF NOT EXISTS idx_caregiver_access_active ON public.caregiver_access(caregiver_id, patient_id) WHERE status = 'active';

-- 7. Publication to Supabase Realtime
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.prescriptions;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN undefined_object THEN null;
END $$;
