import { randomBytes } from 'node:crypto';

const env = (key, fallback) => process.env[key] || fallback;
const isProd = env('NODE_ENV') === 'production';

let secret = env('SESSION_SECRET');
if (!secret) {
  if (isProd) throw new Error('SESSION_SECRET is required in production.');
  secret = randomBytes(32).toString('hex');
  console.warn('[config] SESSION_SECRET not set - using a temporary secret (sessions reset on restart).');
}

const HOUR = 3600e3;

export const config = {
  appName: 'ChatWeaver',
  isProd,
  port: Number(env('PORT', 3000)),
  mongoUri: env('MONGODB_URI'),
  dbName: env('MONGODB_DATABASE', 'chatweaver'),
  sessionSecret: secret,
  admin: { username: env('ADMIN_USERNAME'), password: env('ADMIN_PASSWORD') },
  smtp: {
    host: env('SMTP_HOST'),
    port: Number(env('SMTP_PORT', 587)),
    user: env('SMTP_USER'),
    pass: env('SMTP_PASS'),
    from: env('SMTP_FROM'),
    secure: env('SMTP_SECURE') === 'true' || env('SMTP_PORT') === '465',
  },
  imagekit: { privateKey: env('IMAGEKIT_PRIVATE_KEY'), urlEndpoint: env('IMAGEKIT_URL_ENDPOINT') },
  ttl: {
    message: 72 * HOUR,
    status: 24 * HOUR,
    pendingUpload: HOUR,
    mediaAfterRead: 12 * HOUR,
    noticeAfterRead: 2 * HOUR,
    userSession: 30 * 24 * 3600,
    adminSession: 8 * 3600,
  },
  limits: { file: 25 * 1024 * 1024, text: 4000 },
};
