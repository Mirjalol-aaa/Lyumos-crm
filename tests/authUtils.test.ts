import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClickSignInput,
  buildInternalAuthEmail,
  buildSafePaymentReturnBase,
  canManageTargetUser,
  checkScopeCompatibility,
  escapeLikeLiteral,
  formatDbRoleLabel,
  generateTemporaryPassword,
  isAccountActiveForLogin,
  isAllowedCorsOrigin,
  isBrowserSafeSupabaseKey,
  isSafeLoginIdentifier,
  isValidUsername,
  normalizeDbRole,
  normalizeSupabaseUrl,
  normalizeUsername,
  resolvePortalRole,
  validatePasswordStrength,
} from '../src/lib/authUtils.ts';

test('isSafeLoginIdentifier and escapeLikeLiteral block wildcard/filter injection', () => {
  assert.equal(isSafeLoginIdentifier('Mirjalol'), true);
  assert.equal(isSafeLoginIdentifier('dilshod_k'), true);
  assert.equal(isSafeLoginIdentifier('admin@lumos.uz'), true);
  assert.equal(isSafeLoginIdentifier('%'), false);
  assert.equal(isSafeLoginIdentifier('a,email.ilike.b'), false);
  assert.equal(isSafeLoginIdentifier('admin()'), false);
  assert.equal(escapeLikeLiteral('dilshod_k%100'), 'dilshod\\_k\\%100');
});

test('normalizeUsername and isValidUsername validate clean login identifiers', () => {
  assert.equal(normalizeUsername('  Mirjalol '), 'mirjalol');
  assert.equal(isValidUsername('Mirjalol'), true);
  assert.equal(isValidUsername('hadicha_1'), true);
  assert.equal(isValidUsername('dilshod.k-01'), true);
  assert.equal(isValidUsername('ab'), false);
  assert.equal(isValidUsername('admin@lumos.uz'), false);
  assert.equal(isValidUsername('___'), false);
});

test('buildInternalAuthEmail maps usernames deterministically without needing Gmail', () => {
  assert.equal(buildInternalAuthEmail('Hadicha'), 'hadicha@users.lumos.local');
  assert.equal(buildInternalAuthEmail('sardor_01'), 'sardor_01@users.lumos.local');
});

test('validatePasswordStrength enforces minimum 8 characters and alphanumeric character', () => {
  assert.equal(validatePasswordStrength('short').ok, false);
  assert.equal(validatePasswordStrength('        ').ok, false);
  assert.equal(validatePasswordStrength('Lumos2026!').ok, true);
});

test('resolvePortalRole maps all 5 business roles and never silently downgrades unknown roles to student', () => {
  assert.equal(resolvePortalRole('super_admin'), 'admin');
  assert.equal(resolvePortalRole('admin'), 'admin');
  assert.equal(resolvePortalRole('manager'), 'admin');
  assert.equal(resolvePortalRole('teacher'), 'teacher');
  assert.equal(resolvePortalRole('student'), 'student');
  assert.equal(resolvePortalRole('parent'), 'parent');
  assert.equal(resolvePortalRole('unknown_role'), null);
  assert.equal(resolvePortalRole(null), null);
  assert.equal(normalizeDbRole('branch_admin'), 'manager');
  assert.equal(formatDbRoleLabel('manager'), 'Filial Menejeri');
});

test('checkScopeCompatibility enforces portal boundaries and active status checks', () => {
  assert.equal(isAccountActiveForLogin(true), true);
  assert.equal(isAccountActiveForLogin(null), true);
  assert.equal(isAccountActiveForLogin(false), false);
  assert.equal(checkScopeCompatibility('admin', 'admin_teacher').ok, true);
  assert.equal(checkScopeCompatibility('student', 'admin_teacher').ok, false);
  assert.equal(checkScopeCompatibility('parent', 'admin_teacher').ok, false);
  assert.equal(checkScopeCompatibility('admin', 'student').ok, false);
  assert.equal(checkScopeCompatibility('parent', 'student').ok, true);
});

test('canManageTargetUser prevents managers from escalating privileges or crossing branches', () => {
  assert.equal(
    canManageTargetUser({
      actorRole: 'super_admin',
      targetRole: 'manager',
      actorBranchIds: [],
      targetBranchId: 'BR-2',
    }),
    true
  );

  assert.equal(
    canManageTargetUser({
      actorRole: 'manager',
      targetRole: 'teacher',
      actorBranchIds: ['BR-1'],
      targetBranchId: 'BR-1',
    }),
    true
  );

  assert.equal(
    canManageTargetUser({
      actorRole: 'manager',
      targetRole: 'super_admin',
      actorBranchIds: ['BR-1'],
      targetBranchId: 'BR-1',
    }),
    false
  );

  assert.equal(
    canManageTargetUser({
      actorRole: 'manager',
      targetRole: 'student',
      actorBranchIds: ['BR-1'],
      targetBranchId: 'BR-2',
    }),
    false
  );

  assert.equal(
    canManageTargetUser({
      actorRole: 'teacher',
      targetRole: 'student',
      actorBranchIds: ['BR-1'],
      targetBranchId: 'BR-1',
    }),
    false
  );
});

test('generateTemporaryPassword creates strong unique strings of requested length', () => {
  const p1 = generateTemporaryPassword(12);
  const p2 = generateTemporaryPassword(12);
  assert.equal(p1.length, 12);
  assert.notEqual(p1, p2);
});

test('isBrowserSafeSupabaseKey blocks sb_secret_ and service_role JWT while allowing publishable and anon keys', () => {
  assert.equal(isBrowserSafeSupabaseKey('').ok, false);
  assert.equal(isBrowserSafeSupabaseKey('sb_secret_example_not_for_browser').kind, 'sb_secret');
  assert.equal(isBrowserSafeSupabaseKey('sb_secret_example_not_for_browser').ok, false);
  assert.equal(isBrowserSafeSupabaseKey('sb_publishable_example_public_key').kind, 'sb_publishable');
  assert.equal(isBrowserSafeSupabaseKey('sb_publishable_example_public_key').ok, true);

  const toB64Url = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj)).toString('base64url');
  const anonJwt = `${toB64Url({ alg: 'HS256', typ: 'JWT' })}.${toB64Url({ role: 'anon' })}.sig`;
  const serviceJwt = `${toB64Url({ alg: 'HS256', typ: 'JWT' })}.${toB64Url({ role: 'service_role' })}.sig`;

  assert.equal(isBrowserSafeSupabaseKey(anonJwt).ok, true);
  assert.equal(isBrowserSafeSupabaseKey(anonJwt).kind, 'anon_jwt');
  assert.equal(isBrowserSafeSupabaseKey(serviceJwt).ok, false);
  assert.equal(isBrowserSafeSupabaseKey(serviceJwt).kind, 'service_role_jwt');
});

test('isAllowedCorsOrigin allows production hosts and localhost while blocking untrusted origins', () => {
  assert.equal(isAllowedCorsOrigin('https://mirjalol-aaa.github.io'), true);
  assert.equal(isAllowedCorsOrigin('https://lyumos-crm.vercel.app/'), true);
  assert.equal(isAllowedCorsOrigin('https://lumosuz.vercel.app'), true);
  assert.equal(isAllowedCorsOrigin('http://localhost:3000'), true);
  assert.equal(isAllowedCorsOrigin('https://evil.example.com'), false);
  assert.equal(isAllowedCorsOrigin(null), false);
});

test('buildSafePaymentReturnBase preserves GitHub Pages subpaths and Vercel roots', () => {
  assert.equal(
    buildSafePaymentReturnBase('https://mirjalol-aaa.github.io', '/Lyumos-crm/'),
    'https://mirjalol-aaa.github.io/Lyumos-crm/#/payment/success'
  );
  assert.equal(
    buildSafePaymentReturnBase('https://mirjalol-aaa.github.io', '/Lyumos-crm/index.html'),
    'https://mirjalol-aaa.github.io/Lyumos-crm/#/payment/success'
  );
  assert.equal(
    buildSafePaymentReturnBase('https://lyumos-crm.vercel.app', '/'),
    'https://lyumos-crm.vercel.app/#/payment/success'
  );
});

test('buildClickSignInput includes merchant_prepare_id strictly on action=1 (Complete)', () => {
  const base = {
    clickTransId: '991',
    serviceId: '123',
    secretKey: 'sec',
    merchantTransId: 'tx-uuid',
    merchantPrepareId: 'prep-uuid',
    amountStr: '250000',
    signTime: '2026-12-29 12:00:00',
  };
  assert.equal(
    buildClickSignInput({ ...base, actionStr: '0', action: 0 }),
    '991123sectx-uuid25000002026-12-29 12:00:00'
  );
  assert.equal(
    buildClickSignInput({ ...base, actionStr: '1', action: 1 }),
    '991123sectx-uuidprep-uuid25000012026-12-29 12:00:00'
  );
});

test('normalizeSupabaseUrl strips accidental /rest/v1 or /functions/v1 paths and trailing slashes', () => {
  assert.equal(
    normalizeSupabaseUrl('https://vgdopenwvkoajbtumcwl.supabase.co/rest/v1/'),
    'https://vgdopenwvkoajbtumcwl.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl(' https://vgdopenwvkoajbtumcwl.supabase.co/functions/v1/auth-login '),
    'https://vgdopenwvkoajbtumcwl.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl('https://vgdopenwvkoajbtumcwl.supabase.co/'),
    'https://vgdopenwvkoajbtumcwl.supabase.co'
  );
  assert.equal(normalizeSupabaseUrl('not-a-url'), null);
  assert.equal(normalizeSupabaseUrl(''), null);
});
