import { isValidPhoneNumber } from 'libphonenumber-js/max';

export function isWhatsAppTestEnvironment(nodeEnv: unknown): boolean {
  return nodeEnv === undefined || nodeEnv === '' || nodeEnv === 'development' || nodeEnv === 'test';
}

/** A private link may only use a server-configured HTTPS origin, never a request Host header. */
export function trackingOrigin(value: unknown): string | null {
  if (typeof value !== 'string' || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === 'https:' && (value === url.origin || value === url.origin + '/') ? url.origin : null;
}

/** Without a key the API still starts, but WhatsApp credentials cannot be stored or read. */
export function whatsAppEncryptionKey(value: unknown): Buffer | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error('NECTO_WHATSAPP_ENCRYPTION_KEY must contain exactly 64 hexadecimal characters');
  }
  return Buffer.from(value, 'hex');
}

/**
 * Validates the environment variables on startup. If a required one is missing or weak, the app does
 * not start (better to fail at startup than to run with an insecure configuration).
 */
export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const text = (key: string): string => {
    const value = config[key];
    return typeof value === 'string' ? value.trim() : '';
  };

  const required = ['MONGODB_URI', 'JWT_SECRET', 'OTP_SECRET'];
  const missing = required.filter((key) => text(key) === '');
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
  if (text('JWT_SECRET').length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long');
  }
  if (text('OTP_SECRET').length < 32) {
    throw new Error('OTP_SECRET must be at least 32 characters long');
  }
  if (text('OTP_SECRET') === text('JWT_SECRET')) {
    throw new Error('OTP_SECRET must be different from JWT_SECRET');
  }

  const whatsappKey = whatsAppEncryptionKey(config.NECTO_WHATSAPP_ENCRYPTION_KEY);
  if (whatsappKey && ['JWT_SECRET', 'OTP_SECRET'].some(key => text(key).toLowerCase() === whatsappKey.toString('hex'))) {
    throw new Error('NECTO_WHATSAPP_ENCRYPTION_KEY must be different from JWT_SECRET and OTP_SECRET');
  }

  const staffAccountIds = text('NECTO_STAFF_ACCOUNT_IDS');
  if (staffAccountIds && staffAccountIds.split(',').some((id) => !/^[a-f0-9]{24}$/.test(id.trim()))) {
    throw new Error('NECTO_STAFF_ACCOUNT_IDS must be a comma-separated list of lowercase MongoDB account IDs');
  }
  const localStaffAccess = text('NECTO_INTERNAL_LOCAL_ACCESS');
  if (localStaffAccess && localStaffAccess !== 'true' && localStaffAccess !== 'false') {
    throw new Error('NECTO_INTERNAL_LOCAL_ACCESS must be true or false');
  }
  if (localStaffAccess === 'true' && text('NODE_ENV') !== 'development') {
    throw new Error('NECTO_INTERNAL_LOCAL_ACCESS requires NODE_ENV=development');
  }

  const whatsappDemo = text('NECTO_WHATSAPP_DEMO');
  if (whatsappDemo && whatsappDemo !== 'true' && whatsappDemo !== 'false') {
    throw new Error('NECTO_WHATSAPP_DEMO must be true or false');
  }

  const formats = {
    WHATSAPP_TEST_BUSINESS_ID: /^[a-f0-9]{24}$/,
    WHATSAPP_TEST_PHONE_NUMBER_ID: /^\d{1,32}$/,
    WHATSAPP_TEST_WABA_ID: /^\d{1,32}$/,
    WHATSAPP_GRAPH_VERSION: /^v[1-9]\d*\.\d+$/,
    WHATSAPP_TEST_RECIPIENT: /^\+[1-9]\d{6,14}$/,
    WHATSAPP_VERIFY_TOKEN: /^[A-Za-z0-9_-]{32,128}$/,
    WHATSAPP_APP_SECRET: /^\S{16,256}$/,
  };
  for (const [key, format] of Object.entries(formats)) {
    if (config[key] && (typeof config[key] !== 'string' || !format.test(config[key] as string))) {
      throw new Error('Invalid ' + key);
    }
  }
  if (text('WHATSAPP_TEST_RECIPIENT') && !isValidPhoneNumber(text('WHATSAPP_TEST_RECIPIENT'))) {
    throw new Error('Invalid WHATSAPP_TEST_RECIPIENT');
  }
  const until = text('WHATSAPP_TEST_TURNOS_UNTIL');
  if (until) {
    if (!isWhatsAppTestEnvironment(config.NODE_ENV) || !text('WHATSAPP_TEST_BUSINESS_ID') || !text('WHATSAPP_TEST_RECIPIENT')
      || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(until) || !Number.isFinite(Date.parse(until))) {
      throw new Error('Invalid WHATSAPP_TEST_TURNOS_UNTIL or missing pilot settings');
    }
    if (!trackingOrigin(text('WHATSAPP_TEST_TRACKING_ORIGIN') || text('PUBLIC_APP_URL'))) {
      throw new Error('WhatsApp turn notices require an HTTPS tracking origin');
    }
  }
  const additional = text('WHATSAPP_TEST_ADDITIONAL_RECIPIENTS');
  if (additional && additional.split(',').some(value => !/^\+[1-9]\d{6,14}$/.test(value.trim())
    || !isValidPhoneNumber(value.trim()))) throw new Error('Invalid WHATSAPP_TEST_ADDITIONAL_RECIPIENTS');
  const secrets = ['JWT_SECRET', 'OTP_SECRET', 'NECTO_WHATSAPP_ENCRYPTION_KEY', 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET']
    .map(text).filter(Boolean);
  if (new Set(secrets).size !== secrets.length) throw new Error('WhatsApp requires independent secrets');

  // Mail is optional, but if an SMTP host is set the rest has to make sense.
  if (text('MAIL_SMTP_HOST') !== '') {
    if (text('MAIL_FROM') === '') {
      throw new Error('MAIL_FROM is required when MAIL_SMTP_HOST is set');
    }
    const port = text('MAIL_SMTP_PORT');
    if (port !== '' && !(Number.isInteger(Number(port)) && Number(port) > 0 && Number(port) < 65536)) {
      throw new Error('MAIL_SMTP_PORT must be a valid port number');
    }
    if (text('MAIL_SMTP_USER') !== '' && text('MAIL_SMTP_PASS') === '') {
      throw new Error('MAIL_SMTP_PASS is required when MAIL_SMTP_USER is set');
    }
  }

  // Numeric knobs of the one-time-code policy: when present they must be positive integers.
  for (const key of [
    'OTP_TTL_MINUTES',
    'OTP_MAX_ATTEMPTS',
    'OTP_RESEND_COOLDOWN_SECONDS',
    'OTP_ATTEMPT_WINDOW_MINUTES',
    'OTP_CONTEXT_ATTEMPT_LIMIT',
    'OTP_IP_ATTEMPT_LIMIT',
    'OTP_SEND_WINDOW_MINUTES',
    'OTP_CONTEXT_SEND_LIMIT',
    'OTP_IP_SEND_LIMIT',
    'ADMIN_ACCESS_TOKEN_MINUTES',
    'ADMIN_SESSION_IDLE_MINUTES',
    'ADMIN_SESSION_HOURS',
    'ADMIN_REMEMBER_DAYS',
    'ADMIN_REMEMBER_IDLE_DAYS',
    'ADMIN_SENSITIVE_REVERIFY_MINUTES',
  ]) {
    const raw = text(key);
    if (raw !== '' && !(Number.isInteger(Number(raw)) && Number(raw) > 0)) {
      throw new Error(`${key} must be a positive integer`);
    }
  }
  // A remembered device never lasts more than thirty days, whatever the configuration says.
  if (text('ADMIN_REMEMBER_DAYS') !== '' && Number(text('ADMIN_REMEMBER_DAYS')) > 30) {
    throw new Error('ADMIN_REMEMBER_DAYS must be at most 30');
  }
  return config;
}
