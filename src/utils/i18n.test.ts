import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SITE_COPY,
  fromDashboardLang,
  getLocalizedCompanyMilestones,
  getLocalizedCompanyPrinciples,
  getLocalizedContactFaqs,
  getLocalizedCreatorAvatars,
  getLocalizedExploreTemplates,
  getLocalizedFeatureCards,
  getLocalizedFeaturesMatrix,
  getLocalizedHomeAboutAudiences,
  getLocalizedHomeBrandValues,
  getLocalizedHomeFeatureBanner,
  getLocalizedHomePlatformFeatures,
  getLocalizedHomePlatforms,
  getLocalizedHomeRoleEcosystem,
  getLocalizedHomeSecurityControls,
  getLocalizedHomeServices,
  getLocalizedHowItWorksSteps,
  getLocalizedImpactMetrics,
  getLocalizedNavItems,
  getLocalizedPageDisplayName,
  getLocalizedPricingTiers,
  getLocalizedRoleLabel,
  getLocalizedServiceOfferings,
  getLocalizedTestimonials,
  getLocalizedVideoChapters,
  normalizeAppLanguage,
  resolveInitialLanguage,
  toDashboardLang,
} from './i18n';
import {
  validateContactForm,
  validateOnboardingForm,
  validatePasswordResetEmail,
  validateSignInForm,
} from './heroData';

test('normalizeAppLanguage and resolveInitialLanguage handle URL query, storage, and defaults cleanly', () => {
  assert.equal(normalizeAppLanguage('vi'), 'vi');
  assert.equal(normalizeAppLanguage('VN'), 'vi');
  assert.equal(normalizeAppLanguage('vi-VN'), 'vi');
  assert.equal(normalizeAppLanguage('en'), 'en');
  assert.equal(normalizeAppLanguage('unknown'), 'en');

  assert.equal(resolveInitialLanguage('?lang=vi', 'en'), 'vi');
  assert.equal(resolveInitialLanguage('?lang=en', 'vi'), 'en');
  assert.equal(resolveInitialLanguage('', 'vi'), 'vi');
  assert.equal(resolveInitialLanguage('', 'en'), 'en');
  assert.equal(resolveInitialLanguage('', null), 'vi');

  assert.equal(toDashboardLang('vi'), 'VN');
  assert.equal(toDashboardLang('en'), 'ENG');
  assert.equal(fromDashboardLang('VN'), 'vi');
  assert.equal(fromDashboardLang('ENG'), 'en');
});

test('EN and VI content collections have complete parity across all routes and L&P Home sections', () => {
  assert.deepEqual(
    getLocalizedNavItems('en').map((i) => [i.id, i.sectionId ?? null]),
    getLocalizedNavItems('vi').map((i) => [i.id, i.sectionId ?? null]),
  );
  assert.equal(getLocalizedNavItems('vi').length, 6);
  assert.notEqual(getLocalizedNavItems('en')[0].label, getLocalizedNavItems('vi')[0].label);

  assert.equal(getLocalizedFeatureCards('en').length, 3);
  assert.equal(getLocalizedFeatureCards('vi').length, 3);
  assert.equal(getLocalizedCreatorAvatars('vi').length, 4);
  assert.equal(getLocalizedVideoChapters('vi').length, 3);
  assert.equal(getLocalizedHowItWorksSteps('en').length, 6);
  assert.equal(getLocalizedHowItWorksSteps('vi').length, 6);
  assert.equal(getLocalizedHomeBrandValues('en').length, 3);
  assert.equal(getLocalizedHomeBrandValues('vi').length, 3);
  assert.equal(getLocalizedHomeAboutAudiences('en').length, 3);
  assert.equal(getLocalizedHomeAboutAudiences('vi').length, 3);
  assert.equal(getLocalizedHomeServices('en').length, 3);
  assert.equal(getLocalizedHomeServices('vi').length, 3);
  assert.equal(getLocalizedHomePlatformFeatures('en').length, 5);
  assert.equal(getLocalizedHomePlatformFeatures('vi').length, 5);
  assert.equal(getLocalizedHomeRoleEcosystem('en').length, 6);
  assert.equal(getLocalizedHomeRoleEcosystem('vi').length, 6);
  assert.equal(getLocalizedHomeSecurityControls('en').length, 4);
  assert.equal(getLocalizedHomeSecurityControls('vi').length, 4);
  assert.equal(getLocalizedHomePlatforms('en').length, 2);
  assert.equal(getLocalizedHomePlatforms('vi').length, 2);
  assert.equal(getLocalizedHomeFeatureBanner('en').length, 4);
  assert.equal(getLocalizedHomeFeatureBanner('vi').length, 4);
  assert.deepEqual(
    getLocalizedHomeFeatureBanner('en').map((i) => i.title),
    [
      'Design & Technical Support',
      'Transparent Project Management',
      'Document Security',
      'Connected Web & Mobile',
    ],
  );
  assert.deepEqual(
    getLocalizedHomeFeatureBanner('vi').map((i) => i.title),
    [
      'Hỗ trợ thiết kế & kỹ thuật',
      'Quản lý dự án minh bạch',
      'Bảo mật tài liệu',
      'Kết nối Web & Mobile',
    ],
  );
  for (const legacyStat of ['3 Services', '6 Roles', '6 Stages', 'MongoDB + API']) {
    const bannerStr = JSON.stringify({
      en: getLocalizedHomeFeatureBanner('en'),
      vi: getLocalizedHomeFeatureBanner('vi'),
    });
    assert.equal(bannerStr.includes(legacyStat), false);
  }
  assert.equal(getLocalizedImpactMetrics('vi').length, 4);
  assert.equal(getLocalizedTestimonials('vi').length, 3);
  assert.equal(getLocalizedExploreTemplates('vi').length, 6);
  assert.equal(getLocalizedServiceOfferings('vi').length, 3);
  assert.equal(getLocalizedPricingTiers('vi').length, 3);
  assert.equal(getLocalizedCompanyPrinciples('vi').length, 3);
  assert.equal(getLocalizedCompanyMilestones('vi').length, 3);
  assert.equal(getLocalizedContactFaqs('vi').length, 3);
  assert.equal(getLocalizedFeaturesMatrix('vi').length, 3);

  assert.equal(getLocalizedPageDisplayName('home', 'en'), 'Home');
  assert.equal(getLocalizedPageDisplayName('home', 'vi'), 'Trang chủ');
  assert.equal(getLocalizedRoleLabel('ACC', 'en'), 'Accounting');
  assert.equal(getLocalizedRoleLabel('ACC', 'vi'), 'Kế toán');

  assert.equal(SITE_COPY.en.nav.signIn, 'Sign In');
  assert.equal(SITE_COPY.vi.nav.signIn, 'Đăng nhập');
  assert.equal(SITE_COPY.en.nav.getStarted, 'Get Started');
  assert.equal(SITE_COPY.vi.nav.getStarted, 'Bắt đầu ngay');
});

test('Public L&P brand copy excludes legacy AstraAI or invalid brand variants', () => {
  const serializedPublicContent = JSON.stringify({
    copy: SITE_COPY,
    featuresEn: getLocalizedFeatureCards('en'),
    featuresVi: getLocalizedFeatureCards('vi'),
    servicesEn: getLocalizedHomeServices('en'),
    servicesVi: getLocalizedHomeServices('vi'),
    valuesEn: getLocalizedHomeBrandValues('en'),
    valuesVi: getLocalizedHomeBrandValues('vi'),
    faqsEn: getLocalizedContactFaqs('en'),
    faqsVi: getLocalizedContactFaqs('vi'),
  });

  for (const forbidden of [
    'AstraAI',
    'Astra AI',
    'astraai.studio',
    'LNP',
    'LMP',
    'Light and Power',
    'Lucky Empower',
  ]) {
    assert.equal(
      serializedPublicContent.toLowerCase().includes(forbidden.toLowerCase()),
      false,
      `Found forbidden brand string: ${forbidden}`,
    );
  }

  assert.ok(SITE_COPY.en.footer.fullName.includes('L&P – Lucky & Power'));
  assert.ok(SITE_COPY.vi.footer.fullName.includes('L&P – Lucky & Power'));
});

test('form validators return localized English or Vietnamese error messages when lang is passed', () => {
  const enContact = validateContactForm({ name: '', email: 'a@b.com', topic: 'G', message: '1234567890' }, 'en');
  const viContact = validateContactForm({ name: '', email: 'a@b.com', topic: 'G', message: '1234567890' }, 'vi');
  assert.equal(enContact.valid, false);
  assert.equal(viContact.valid, false);
  assert.notEqual(enContact.error, viContact.error);

  const enOnboard = validateOnboardingForm({ email: 'bad', focusArea: 'productivity' }, 'en');
  const viOnboard = validateOnboardingForm({ email: 'bad', focusArea: 'productivity' }, 'vi');
  assert.notEqual(enOnboard.error, viOnboard.error);

  const enSignIn = validateSignInForm({ email: 'bad', password: '123' }, 'en');
  const viSignIn = validateSignInForm({ email: 'bad', password: '123' }, 'vi');
  assert.notEqual(enSignIn.error, viSignIn.error);

  const enReset = validatePasswordResetEmail('bad', 'en');
  const viReset = validatePasswordResetEmail('bad', 'vi');
  assert.notEqual(enReset.error, viReset.error);
});
