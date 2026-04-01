import crypto from 'crypto';

const ITERATIONS = 120000;
const KEY_LENGTH = 64;
const DIGEST = 'sha512';
const PREFIX = 'pbkdf2';

export const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(String(password || ''), salt, ITERATIONS, KEY_LENGTH, DIGEST)
    .toString('hex');

  return `${PREFIX}$${ITERATIONS}$${salt}$${hash}`;
};

export const isHashedPassword = (value) => String(value || '').startsWith(`${PREFIX}$`);

export const verifyPassword = (password, storedPassword) => {
  const stored = String(storedPassword || '');
  if (!stored) return false;

  if (!isHashedPassword(stored)) {
    return String(password || '') === stored;
  }

  const [, iterationsText, salt, hash] = stored.split('$');
  const iterations = Number(iterationsText) || ITERATIONS;
  const candidate = crypto
    .pbkdf2Sync(String(password || ''), salt, iterations, KEY_LENGTH, DIGEST)
    .toString('hex');

  return crypto.timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(hash, 'hex'));
};
