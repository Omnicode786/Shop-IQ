import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boundedInteger, publicAiAvailability, TenantTurnLimiter, AiCapacityError } from '../src/lib/ai/pilot-safety.ts';
import { sessionMatchesUser, loginDestination } from '../src/lib/session-authority.ts';

test('blank controls use intended defaults and malformed/oversized values are bounded', () => {
  assert.equal(boundedInteger('', 12, 1, 100), 12);
  assert.equal(boundedInteger('  ', 25_000, 1_000, 60_000), 25_000);
  assert.equal(boundedInteger('NaN', 12, 1, 100), 12);
  assert.equal(boundedInteger('100000', 12, 1, 100), 100);
  assert.equal(boundedInteger('-1', 12, 1, 100), 1);
  assert.equal(boundedInteger('5.9', 12, 1, 100), 5);
});

test('tenant burst limiter keeps independent allowances and resets when the window expires', () => {
  const limiter = new TenantTurnLimiter();
  assert.equal(limiter.take('shop-a', 2, 1000), true);
  assert.equal(limiter.take('shop-a', 2, 1001), true);
  assert.equal(limiter.take('shop-a', 2, 1002), false);
  assert.equal(limiter.take('shop-b', 2, 1002), true);
  assert.equal(limiter.take('shop-a', 2, 61_000), true);
});

test('bounded limiter does not let distinct tenants grow memory without limit', () => {
  const limiter = new TenantTurnLimiter();
  assert.equal(limiter.take('a', 10, 0, 100, 2), true);
  assert.equal(limiter.take('b', 10, 1, 100, 2), true);
  assert.equal(limiter.take('c', 10, 2, 100, 2), false);
  assert.equal(limiter.take('c', 10, 101, 100, 2), true);
  assert.equal(new AiCapacityError().name, 'AiCapacityError');
});

test('tenant users receive no global counters provider identifiers or raw errors', () => {
  const snapshot = { configured: true, keys: [{ status: 'available', id: 'fake-key-id', lastError: 'mock error' }], totals: { requests: 99 }, lastQuotaError: 'mock error' };
  assert.deepEqual(publicAiAvailability(snapshot), { state: 'available' });
  assert.deepEqual(publicAiAvailability({ ...snapshot, keys: [{ status: 'cooling_down' }] }), { state: 'busy' });
  assert.deepEqual(publicAiAvailability({ ...snapshot, configured: false }), { state: 'unavailable' });
});

test('a signed session only grants access with matching active shop and role', () => {
  const session = { sub: 'one', shopId: 'a', role: 'ADMIN' };
  const active = { id: 'one', shopId: 'a', role: 'ADMIN', status: 'ACTIVE' };
  assert.equal(sessionMatchesUser(session, active), true);
  assert.equal(sessionMatchesUser(session, { ...active, status: 'SUSPENDED' }), false);
  assert.equal(sessionMatchesUser(session, { ...active, status: 'INVITED' }), false);
  assert.equal(sessionMatchesUser(session, { ...active, role: 'STAFF' }), false);
  assert.equal(sessionMatchesUser(session, { ...active, shopId: 'b' }), false);
  assert.equal(sessionMatchesUser(session, { ...active, id: 'two' }), false);
  assert.equal(sessionMatchesUser(session, null), false);
});

test('sign-in destination stays inside authorized local routes', () => {
  assert.equal(loginDestination('/admin/products', '/admin/dashboard'), '/admin/products');
  assert.equal(loginDestination('/admin/products', '/staff/dashboard'), '/staff/dashboard');
  for (const value of ['https://example.com', '//example.com', '/admin/../login', 'javascript:alert(1)', '/admin/%2f%2fexample.com', '/staff\\example.com']) {
    assert.equal(loginDestination(value, '/staff/dashboard'), '/staff/dashboard');
  }
});

test('source wiring uses the tested policies at the actual server and sign-in boundaries', () => {
  const text = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  assert.match(text('src/lib/auth.ts'), /sessionMatchesUser\(session, user\) \? user : null/);
  assert.match(text('src/app/api/ai/usage/route.ts'), /publicAiAvailability\(getGeminiUsageSnapshot\(\)\)/);
  assert.match(text('src/lib/ai/shopiq-agent.ts'), /tenantTurnLimiter\.take\(input\.user\.shopId, perMinute\)/);
  assert.match(text('src/lib/ai/shopiq-agent.ts'), /cacheable: false/);
  assert.match(text('src/lib/ai/index.ts'), /this\.queue\.length >= maxPending/);
  assert.match(text('src/lib/ai/index.ts'), /job\.expiresAt <= Date\.now\(\)/);
  assert.match(text('src/lib/ai/index.ts'), /providerAttempts >= maxProviderAttempts/);
  assert.match(text('src/app/api/ai/chat/route.ts'), /text\.length > maxQuestionLength/);
  assert.match(text('src/app/api/ai/chat/route.ts'), /error instanceof AiCapacityError/);
  assert.doesNotMatch(text('src/components/auth/login-form.tsx'), /demo12345|owner@shopiq\.dev|staff@shopiq\.dev/);
});

