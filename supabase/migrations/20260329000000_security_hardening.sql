-- =====================================================
-- SECURITY HARDENING MIGRATION
-- =====================================================
-- Run this SQL in Supabase Dashboard → SQL Editor
-- =====================================================

-- 1. ENABLE EMAIL CONFIRMATION (if not already enabled)
-- Note: Configure in Dashboard: Authentication → Providers → Email → Confirm email = ON
-- This SQL just documents the requirement

-- 2. ADD FAILED LOGIN TRACKING TABLE
CREATE TABLE IF NOT EXISTS public.failed_login_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    ip_address TEXT,
    attempted_at TIMESTAMPTZ DEFAULT NOW(),
    user_agent TEXT
);

-- 3. RATE LIMIT TABLE FOR LOGIN ATTEMPTS
CREATE TABLE IF NOT EXISTS public.login_rate_limits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    attempt_count INTEGER DEFAULT 1,
    locked_until TIMESTAMPTZ,
    last_attempted_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. ENABLE RLS ON NEW TABLES
ALTER TABLE public.failed_login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_rate_limits ENABLE ROW LEVEL SECURITY;

-- 5. POLICY: Only service role can access rate limit tables
CREATE POLICY "service_role_full_access_failed" ON public.failed_login_attempts
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "service_role_full_access_ratelimit" ON public.login_rate_limits
FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 6. FUNCTION: Check if account is locked
CREATE OR REPLACE FUNCTION public.is_account_locked(email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    locked BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM public.login_rate_limits
        WHERE email = login_rate_limits.email
        AND locked_until > NOW()
    ) INTO locked;
    RETURN COALESCE(locked, FALSE);
END;
$$;

-- 7. FUNCTION: Record failed login attempt
CREATE OR REPLACE FUNCTION public.record_failed_login(email TEXT, ip_address TEXT, user_agent TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Log the attempt
    INSERT INTO public.failed_login_attempts (email, ip_address, user_agent)
    VALUES (email, ip_address, user_agent);
    
    -- Update rate limit
    INSERT INTO public.login_rate_limits (email, attempt_count, last_attempted_at)
    VALUES (email, 1, NOW())
    ON CONFLICT (email) DO UPDATE SET
        attempt_count = login_rate_limits.attempt_count + 1,
        last_attempted_at = NOW(),
        locked_until = CASE 
            WHEN login_rate_limits.attempt_count + 1 >= 5 THEN NOW() + INTERVAL '15 minutes'
            ELSE login_rate_limits.locked_until
        END;
END;
$$;

-- 8. FUNCTION: Reset rate limit on successful login
CREATE OR REPLACE FUNCTION public.reset_login_rate_limit(email TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    DELETE FROM public.login_rate_limits WHERE email = email;
END;
$$;

-- 9. CLEANUP: Remove old failed attempts (older than 24 hours)
CREATE OR REPLACE FUNCTION public.cleanup_old_attempts()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    DELETE FROM public.failed_login_attempts WHERE attempted_at < NOW() - INTERVAL '24 hours';
    DELETE FROM public.login_rate_limits WHERE last_attempted_at < NOW() - INTERVAL '24 hours' AND locked_until IS NULL;
END;
$$;

-- 10. VIEW: Security dashboard data (for admin monitoring)
CREATE OR REPLACE VIEW public.security_stats AS
SELECT 
    (SELECT COUNT(*) FROM public.failed_login_attempts WHERE attempted_at > NOW() - INTERVAL '24 hours') AS failed_attempts_24h,
    (SELECT COUNT(*) FROM public.login_rate_limits WHERE locked_until > NOW()) AS currently_locked,
    (SELECT COUNT(*) FROM public.failed_login_attempts WHERE attempted_at > NOW() - INTERVAL '1 hour') AS failed_attempts_1h;

-- =====================================================
-- IMPORTANT: After running this SQL, you MUST set:
-- 
-- 1. In Supabase Dashboard → Authentication → Providers → Email:
--    - Enable "Confirm email" = ON
--    - Set password minimum length to 8 characters
--
-- 2. In Edge Functions → Secrets, add:
--    ALLOWED_ORIGINS=https://your-domain.ru,https://www.your-domain.ru
--
-- 3. Enable 2FA for admin accounts
-- =====================================================
