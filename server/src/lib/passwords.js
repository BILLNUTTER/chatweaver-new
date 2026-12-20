import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(`${salt}:${key.toString('hex')}`))));
}

export function verifyPassword(password, stored) {
  const [salt, expected] = String(stored || '').split(':');
  if (!salt || !expected) return Promise.resolve(false);
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 64, (err, key) => {
      if (err) return reject(err);
      const want = Buffer.from(expected, 'hex');
      resolve(key.length === want.length && timingSafeEqual(key, want));
    }));
}
