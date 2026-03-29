-- Security logging table
CREATE TABLE IF NOT EXISTS security_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    user_id UUID,
    email TEXT,
    phone TEXT,
    path TEXT,
    method TEXT,
    status_code INTEGER,
    error_message TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for querying by IP and time
CREATE INDEX IF NOT EXISTS idx_security_logs_ip_created 
ON security_logs(ip_address, created_at DESC);

-- Index for querying by user
CREATE INDEX IF NOT EXISTS idx_security_logs_user_created 
ON security_logs(user_id, created_at DESC);

-- Index for querying by event type
CREATE INDEX IF NOT EXISTS idx_security_logs_event_created 
ON security_logs(event_type, created_at DESC);

-- Login attempts tracking table
CREATE TABLE IF NOT EXISTS login_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ip_address TEXT NOT NULL,
    email TEXT,
    success BOOLEAN NOT NULL DEFAULT FALSE,
    failure_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for brute force detection
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_created 
ON login_attempts(ip_address, created_at DESC);

-- Rate limit tracking
CREATE TABLE IF NOT EXISTS rate_limit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    identifier TEXT NOT NULL,
    identifier_type TEXT NOT NULL, -- 'ip', 'phone', 'user_id'
    event_type TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_identifier_created 
ON rate_limit_log(identifier, created_at DESC);

-- Function to log security events
CREATE OR REPLACE FUNCTION log_security_event(
    p_event_type TEXT,
    p_ip_address TEXT DEFAULT NULL,
    p_user_id UUID DEFAULT NULL,
    p_email TEXT DEFAULT NULL,
    p_path TEXT DEFAULT NULL,
    p_status_code INTEGER DEFAULT NULL,
    p_error_message TEXT DEFAULT NULL,
    p_metadata JSONB DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_log_id UUID;
BEGIN
    INSERT INTO security_logs (
        event_type, ip_address, user_id, email, path, 
        status_code, error_message, metadata
    ) VALUES (
        p_event_type, p_ip_address, p_user_id, p_email, p_path,
        p_status_code, p_error_message, p_metadata
    ) RETURNING id INTO v_log_id;
    
    RETURN v_log_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check for suspicious activity (brute force)
CREATE OR REPLACE FUNCTION check_suspicious_activity(
    p_ip_address TEXT,
    p_window_minutes INTEGER DEFAULT 10,
    p_max_attempts INTEGER DEFAULT 10
)
RETURNS BOOLEAN AS $$
DECLARE
    v_attempt_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_attempt_count
    FROM login_attempts
    WHERE ip_address = p_ip_address
      AND created_at > NOW() - (p_window_minutes || ' minutes')::INTERVAL
      AND success = FALSE;
    
    RETURN v_attempt_count >= p_max_attempts;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get failed login count from IP in last hour
CREATE OR REPLACE FUNCTION get_failed_login_count(p_ip_address TEXT)
RETURNS INTEGER AS $$
DECLARE
    v_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM login_attempts
    WHERE ip_address = p_ip_address
      AND created_at > NOW() - INTERVAL '1 hour'
      AND success = FALSE;
    
    RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Enable RLS
ALTER TABLE security_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_log ENABLE ROW LEVEL SECURITY;

-- Policy: only service role can insert (for Edge Functions)
CREATE POLICY "Service role can insert security logs"
ON security_logs FOR INSERT
TO service_role
WITH CHECK (true);

CREATE POLICY "Service role can insert login attempts"
ON login_attempts FOR INSERT
TO service_role
WITH CHECK (true);

CREATE POLICY "Service role can insert rate limit logs"
ON rate_limit_log FOR INSERT
TO service_role
WITH CHECK (true);

-- Policy: admins can read
CREATE POLICY "Admins can read security logs"
ON security_logs FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM user_roles
        WHERE user_id = auth.uid() AND role = 'admin'
    )
);

CREATE POLICY "Admins can read login attempts"
ON login_attempts FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM user_roles
        WHERE user_id = auth.uid() AND role = 'admin'
    )
);
