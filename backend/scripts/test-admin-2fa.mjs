#!/usr/bin/env node
// End-to-end check of two-step sign-in against a RUNNING instance, using a
// platform admin that has NOT set it up yet (it enrols that account).
//
//   EMAIL=owner@example.com PASSWORD='...' node scripts/test-admin-2fa.mjs
//
// BASE_URL defaults to http://localhost:3001. Prints the authenticator key and
// recovery codes it was given — keep them if this is a real account, or reset
// afterwards with:  pnpm admin:reset-2fa <email>
import { createHmac } from 'node:crypto';

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3001';
const { EMAIL, PASSWORD } = process.env;
if (!EMAIL || !PASSWORD) {
  console.error('Set EMAIL and PASSWORD of a platform admin.');
  process.exit(2);
}

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Decode(text) {
  let bits = 0, value = 0;
  const out = [];
  for (const ch of text.replace(/\s/g, '')) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
const step = () => Math.floor(Date.now() / 30000);
function totp(secret, s) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(s));
  const d = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const o = d[19] & 15;
  return String((((d[o] & 127) << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) % 1e6).padStart(6, '0');
}
async function login(totpCode) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD, userType: 'PLATFORM', ...(totpCode && { totpCode }) }),
  });
  const body = await res.json();
  return { ok: res.ok, code: body.error?.code, details: body.error?.details, data: body.data, session: Boolean(res.headers.get('set-cookie')) };
}
let failed = 0;
function check(label, pass, extra = '') {
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!pass) failed++;
}

const first = await login();
if (first.code !== 'TWO_FACTOR_SETUP_REQUIRED') {
  console.error(`Expected a fresh admin (TWO_FACTOR_SETUP_REQUIRED) but got: ${first.code ?? (first.ok ? 'signed in without a second step' : 'error')}.`);
  console.error('If this account is already set up, reset it first:  pnpm admin:reset-2fa ' + EMAIL);
  process.exit(1);
}
const secret = first.details.secret;
check('password alone gives no session, setup is required', !first.session);
console.log(`       authenticator key: ${secret}`);

const wrong = await login('000000');
check('a wrong code is refused', wrong.code === 'TWO_FACTOR_INVALID' && !wrong.session, wrong.code);

const used = step();
const enrol = await login(totp(secret, used));
const codes = enrol.data?.recoveryCodes ?? [];
check('a correct code completes setup and signs in', enrol.ok && enrol.session);
check('8 recovery codes are issued once', codes.length === 8);
if (codes.length) console.log(`       recovery codes: ${codes.join('  ')}`);

const noCode = await login();
check('next sign-in asks for a code', noCode.code === 'TWO_FACTOR_REQUIRED' && !noCode.session, noCode.code);

const replay = await login(totp(secret, used));
check('the code already used is refused (no replay)', replay.code === 'TWO_FACTOR_INVALID', replay.code);

process.stdout.write('       waiting for the next 30-second code');
while (step() <= used) { await new Promise((r) => setTimeout(r, 1000)); process.stdout.write('.'); }
console.log();
const fresh = await login(totp(secret, step()));
check('a fresh code signs in', fresh.ok && fresh.session, fresh.code);

if (codes.length) {
  const rec = await login(codes[0]);
  check('a recovery code signs in', rec.ok && rec.session, rec.code);
  const again = await login(codes[0]);
  check('the same recovery code cannot be reused', again.code === 'TWO_FACTOR_INVALID', again.code);
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll two-step sign-in checks passed.');
process.exit(failed ? 1 : 0);
