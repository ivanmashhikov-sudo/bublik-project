export enum LogLevel {
  DEBUG = "DEBUG",
  INFO = "INFO",
  WARN = "WARN",
  ERROR = "ERROR",
  SECURITY = "SECURITY",
}

export enum SecurityEventType {
  FAILED_LOGIN = "FAILED_LOGIN",
  SUCCESSFUL_LOGIN = "SUCCESSFUL_LOGIN",
  RATE_LIMITED = "RATE_LIMITED",
  INVALID_SIGNATURE = "INVALID_SIGNATURE",
  SUSPICIOUS_ACTIVITY = "SUSPICIOUS_ACTIVITY",
  AUTH_ATTEMPT_BLOCKED = "AUTH_ATTEMPT_BLOCKED",
  WEBHOOK_FAILED = "WEBHOOK_FAILED",
  ADMIN_ACTION = "ADMIN_ACTION",
  API_ERROR = "API_ERROR",
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  event: string;
  ip?: string;
  userId?: string;
  email?: string;
  phone?: string;
  userAgent?: string;
  path?: string;
  method?: string;
  statusCode?: number;
  duration?: number;
  error?: string;
  metadata?: Record<string, unknown>;
}

function getClientIP(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

function formatLog(entry: LogEntry): string {
  return JSON.stringify({
    timestamp: entry.timestamp,
    level: entry.level,
    event: entry.event,
    ip: entry.ip,
    userId: entry.userId,
    email: entry.email,
    phone: entry.phone,
    userAgent: req => req.headers.get("user-agent"),
    path: entry.path,
    method: entry.method,
    statusCode: entry.statusCode,
    duration: entry.duration,
    error: entry.error,
    metadata: entry.metadata,
  });
}

function createLogEntry(
  level: LogLevel,
  event: string,
  req?: Request,
  metadata?: Record<string, unknown>
): LogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    event,
    ip: req ? getClientIP(req) : undefined,
    userAgent: req?.headers.get("user-agent"),
    path: req?.url,
    method: req?.method,
    ...metadata,
  };
}

export function logInfo(event: string, req?: Request, metadata?: Record<string, unknown>) {
  const entry = createLogEntry(LogLevel.INFO, event, req, metadata);
  console.log(formatLog(entry));
}

export function logWarn(event: string, req?: Request, metadata?: Record<string, unknown>) {
  const entry = createLogEntry(LogLevel.WARN, event, req, metadata);
  console.warn(formatLog(entry));
}

export function logError(event: string, req?: Request, error?: Error, metadata?: Record<string, unknown>) {
  const entry = createLogEntry(LogLevel.ERROR, event, req, {
    error: error?.message,
    stack: error?.stack,
    ...metadata,
  });
  console.error(formatLog(entry));
}

export function logSecurity(
  event: SecurityEventType,
  req?: Request,
  metadata?: Record<string, unknown>
) {
  const entry = createLogEntry(LogLevel.SECURITY, event, req, metadata);
  console.error(`[SECURITY] ${formatLog(entry)}`);
}

export function logAuthAttempt(
  success: boolean,
  email: string,
  req?: Request,
  errorMessage?: string
) {
  const event = success ? SecurityEventType.SUCCESSFUL_LOGIN : SecurityEventType.FAILED_LOGIN;
  logSecurity(event, req, {
    email,
    error: errorMessage,
  });
}

export function logRateLimited(
  identifier: string,
  type: "ip" | "phone" | "user",
  req?: Request
) {
  logSecurity(SecurityEventType.RATE_LIMITED, req, {
    identifier,
    type,
  });
}

export function logInvalidSignature(
  provider: "yookassa" | "stripe" | "telegram",
  req?: Request
) {
  logSecurity(SecurityEventType.INVALID_SIGNATURE, req, {
    provider,
  });
}

export function logAdminAction(
  action: string,
  adminUserId: string,
  targetUserId?: string,
  metadata?: Record<string, unknown>
) {
  logSecurity(SecurityEventType.ADMIN_ACTION, undefined, {
    action,
    adminUserId,
    targetUserId,
    ...metadata,
  });
}

export function withLogging<T extends (...args: any[]) => Promise<Response>>(
  handler: T,
  functionName: string
): T {
  return (async (...args: Parameters<T>): Promise<Response> => {
    const startTime = Date.now();
    const req = args[0] as Request;

    try {
      const response = await handler(...args);
      const duration = Date.now() - startTime;

      logInfo(`${functionName}.success`, req, {
        statusCode: response.status,
        duration,
      });

      return response;
    } catch (error) {
      const duration = Date.now() - startTime;
      const err = error as Error;

      logError(`${functionName}.error`, req, err, {
        duration,
      });

      return new Response(
        JSON.stringify({ error: "Internal server error" }),
        { status: 500 }
      );
    }
  }) as T;
}

const suspiciousPatterns = {
  sqlInjection: /('|"|;|--|union|select|insert|update|delete|drop|exec|script)/i,
  xss: /(<script|javascript:|onerror=|onclick=)/i,
  pathTraversal: /(\.\.|\.\/|%2e%2e)/i,
};

export function detectSuspiciousActivity(
  ...values: string[]
): { detected: boolean; patterns: string[] } {
  const detectedPatterns: string[] = [];

  for (const value of values) {
    for (const [patternName, regex] of Object.entries(suspiciousPatterns)) {
      if (regex.test(value)) {
        detectedPatterns.push(patternName);
      }
    }
  }

  return {
    detected: detectedPatterns.length > 0,
    patterns: detectedPatterns,
  };
}
