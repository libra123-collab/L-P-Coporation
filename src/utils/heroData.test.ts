import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CREATOR_AVATARS,
  EXPLORE_TEMPLATES,
  FEATURE_CARDS,
  HERO_BACKGROUND_VIDEO_URL,
  NAV_ITEMS,
  SIGN_IN_ROLES,
  USER_ROLES,
  computeLoadingProgress,
  computeTierPrice,
  filterExploreTemplates,
  getFeatureById,
  getPageDisplayName,
  getRemainingSignInRoles,
  getRemainingUserRoles,
  getUserRoleByCode,
  parsePageFromHash,
  validateContactForm,
  validateOnboardingForm,
  validatePasswordResetEmail,
  validateSignInForm,
  validateSignUpForm,
} from './heroData';

test('hero background video URL points to the requested Cloudinary mp4', () => {
  assert.equal(
    HERO_BACKGROUND_VIDEO_URL,
    'https://res.cloudinary.com/lnkfxcts/video/upload/v1795408813/videoedittor.mp4',
  );
});

test('navigation contains exact 5 pages in order: Home, Features, About, Services, Contact', () => {
  assert.deepEqual(
    NAV_ITEMS.map((item) => item.label),
    ['Home', 'Features', 'About', 'Services', 'Contact'],
  );
});

test('feature cards match the three AstraAI service groups', () => {
  assert.deepEqual(
    FEATURE_CARDS.map((card) => card.title),
    ['Management Support', 'Design Support', 'Document Security'],
  );
  assert.equal(getFeatureById('creative').subtitle, 'Concept sprints & deliverable reviews.');
});

test('creator avatars list has 4 portrait items', () => {
  assert.equal(CREATOR_AVATARS.length, 4);
  for (const avatar of CREATOR_AVATARS) {
    assert.ok(avatar.src.startsWith('/src/assets/images/'));
  }
});

test('onboarding validation rejects empty and malformed emails', () => {
  assert.deepEqual(validateOnboardingForm({ email: '   ', focusArea: 'productivity' }), {
    valid: false,
    error: 'Please enter your email address to continue.',
  });
  assert.deepEqual(validateOnboardingForm({ email: 'not-an-email', focusArea: 'creative' }), {
    valid: false,
    error: 'Please enter a valid email address.',
  });
  assert.deepEqual(validateOnboardingForm({ email: 'alex@astra.ai', focusArea: 'security' }), {
    valid: true,
  });
});

test('contact form validation enforces name, email, and minimum message length', () => {
  assert.equal(
    validateContactForm({ name: '', email: 'a@b.com', topic: 'General', message: 'Hello there!' }).valid,
    false,
  );
  assert.equal(
    validateContactForm({ name: 'Maya', email: 'bad-email', topic: 'General', message: 'Hello there!' }).valid,
    false,
  );
  assert.equal(
    validateContactForm({ name: 'Maya', email: 'maya@astra.ai', topic: 'General', message: 'Short' }).valid,
    false,
  );
  assert.equal(
    validateContactForm({
      name: 'Maya',
      email: 'maya@astra.ai',
      topic: 'Enterprise',
      message: 'We would like a custom studio onboarding demo.',
    }).valid,
    true,
  );
});

test('explore template filtering filters by category and search query', () => {
  assert.equal(filterExploreTemplates(EXPLORE_TEMPLATES, 'all', '').length, 6);
  assert.equal(filterExploreTemplates(EXPLORE_TEMPLATES, 'creative', '').length, 2);
  const searchHits = filterExploreTemplates(EXPLORE_TEMPLATES, 'all', 'audit');
  assert.equal(searchHits.length, 1);
  assert.equal(searchHits[0].id, 'security-audit');
});

test('computeTierPrice applies 20% annual discount and formats Custom/Free tiers', () => {
  assert.equal(computeTierPrice(0, 'annual'), '$0');
  assert.equal(computeTierPrice(24, 'monthly'), '$24');
  assert.equal(computeTierPrice(24, 'annual'), '$19');
  assert.equal(computeTierPrice(null, 'annual'), 'Custom');
});

test('parsePageFromHash resolves valid routes and defaults unknown hashes to home', () => {
  assert.equal(parsePageFromHash('#explore'), 'explore');
  assert.equal(parsePageFromHash('#services'), 'services');
  assert.equal(parsePageFromHash('#unknown'), 'home');
});

test('SIGN_IN_ROLES defines 5 staff roles excluding KH (Khách hàng)', () => {
  assert.deepEqual(
    SIGN_IN_ROLES.map((r) => [r.code, r.label]),
    [
      ['AD', 'Admin'],
      ['ACC', 'Kế toán'],
      ['CS', 'Chăm sóc khách hàng'],
      ['KT', 'Kỹ thuật'],
      ['HR', 'Tuyển dụng'],
    ],
  );
  assert.equal(SIGN_IN_ROLES.some((r) => (r.code as string) === 'KH'), false);
  assert.equal(getRemainingSignInRoles(null).length, 5);
  const remainingFromKT = getRemainingSignInRoles('KT');
  assert.equal(remainingFromKT.length, 4);
  assert.equal(remainingFromKT.some((r) => r.code === 'KT'), false);
  assert.equal(remainingFromKT.some((r) => (r.code as string) === 'KH'), false);
  assert.equal(getUserRoleByCode('KH').label, 'Khách hàng');
  assert.equal(getRemainingUserRoles('KT').length, 5);
});

test('sign-up validation enforces name, email, password length, and matching confirmation without role', () => {
  assert.equal(
    validateSignUpForm({
      name: 'A',
      email: 'elena@astra.ai',
      password: 'password123',
      confirmPassword: 'password123',
    }).valid,
    false,
  );
  assert.equal(
    validateSignUpForm({
      name: 'Elena Vance',
      email: 'elena@astra.ai',
      password: 'short',
      confirmPassword: 'short',
    }).valid,
    false,
  );
  assert.equal(
    validateSignUpForm({
      name: 'Elena Vance',
      email: 'elena@astra.ai',
      password: 'password123',
      confirmPassword: 'password456',
    }).valid,
    false,
  );
  assert.equal(
    validateSignUpForm({
      name: 'Elena Vance',
      email: 'elena@astra.ai',
      password: 'password123',
      confirmPassword: 'password123',
    }).valid,
    true,
  );
});

test('sign-in and password reset validations enforce valid email, password, and optional role', () => {
  assert.equal(validateSignInForm({ email: 'bad', password: 'password123' }).valid, false);
  assert.equal(validateSignInForm({ email: 'user@astra.ai', password: '123' }).valid, false);
  assert.equal(
    validateSignInForm({ email: 'user@astra.ai', password: 'password123', role: 'KT' }).valid,
    true,
  );
  assert.equal(
    validateSignInForm({ email: 'user@astra.ai', password: 'password123', role: 'KH' }).valid,
    true,
  );
  assert.equal(validatePasswordResetEmail('invalid').valid, false);
  assert.equal(validatePasswordResetEmail('user@astra.ai').valid, true);
});

test('computeLoadingProgress smoothly interpolates from 0 to 100 monotonically', () => {
  assert.equal(computeLoadingProgress(0, 680), 0);
  assert.equal(computeLoadingProgress(-50, 680), 0);
  const early = computeLoadingProgress(120, 680);
  const mid = computeLoadingProgress(340, 680);
  const late = computeLoadingProgress(600, 680);
  assert.ok(early > 0 && early < mid);
  assert.ok(mid < late && late < 100);
  assert.equal(computeLoadingProgress(680, 680), 100);
  assert.equal(computeLoadingProgress(900, 680), 100);
});

test('getPageDisplayName returns clean labels for all routes', () => {
  assert.equal(getPageDisplayName('home'), 'Home');
  assert.equal(getPageDisplayName('features'), 'Features');
  assert.equal(getPageDisplayName('about'), 'About');
  assert.equal(getPageDisplayName('services'), 'Services');
  assert.equal(getPageDisplayName('contact'), 'Contact');
  assert.equal(getPageDisplayName('explore'), 'Explore Studio');
  assert.equal(getPageDisplayName('dashboard'), 'Workspace Dashboard');
  assert.equal(parsePageFromHash('#dashboard'), 'dashboard');
});

