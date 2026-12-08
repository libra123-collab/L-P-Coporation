import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConstrainedStaffEmail,
  extractLastNameEmailSlug,
  formatCreatedDateLabel,
  formatProvisionedCredentialsNote,
  generateReadableStaffPasscode,
  generateTemporaryStaffPassword,
  getProvisionableStaffRoles,
  isPasswordDerivedFromBirthDate,
  isValidDateInputValue,
  validateStaffCredentialStrength,
  validateStaffProvisionForm,
  validateStaffSelfPasswordChange,
} from './staffProvisioning';

test('getProvisionableStaffRoles returns 5 operational roles excluding KH (Khách hàng)', () => {
  const roles = getProvisionableStaffRoles();
  assert.deepEqual(
    roles.map((r) => r.code),
    ['AD', 'ACC', 'CS', 'KT', 'HR'],
  );
  assert.equal(roles.some((r) => (r.code as string) === 'KH'), false);
});

test('extractLastNameEmailSlug and buildConstrainedStaffEmail format lastName.role@lsstudio.com', () => {
  assert.equal(extractLastNameEmailSlug('Nguyễn Minh Linh'), 'linh');
  assert.equal(extractLastNameEmailSlug('Đỗ Minh Đức'), 'duc');
  assert.equal(extractLastNameEmailSlug('Trần Thị Ánh'), 'anh');
  assert.equal(buildConstrainedStaffEmail('Nguyễn Văn An', 'ACC'), 'an.acc@lsstudio.com');
  assert.equal(buildConstrainedStaffEmail('Đỗ Minh Đức', 'KT'), 'duc.kt@lsstudio.com');
  assert.equal(
    buildConstrainedStaffEmail('Trần Hoài An', 'ACC', ['an.acc@lsstudio.com']),
    'an2.acc@lsstudio.com',
  );
  assert.equal(
    buildConstrainedStaffEmail('Lê Bình An', 'ACC', ['an.acc@lsstudio.com', 'an2.acc@lsstudio.com']),
    'an3.acc@lsstudio.com',
  );
  assert.equal(buildConstrainedStaffEmail('   ', 'ACC'), '');
});

test('Stage 1 credential rules reject DOB/8-digit passwords and accept strong personal passwords', () => {
  assert.equal(isPasswordDerivedFromBirthDate('03021990'), true);
  assert.equal(isPasswordDerivedFromBirthDate('19900203'), true);
  assert.equal(isPasswordDerivedFromBirthDate('03/02/1990', '1990-02-03'), true);
  assert.equal(isPasswordDerivedFromBirthDate('An03021990!', '1990-02-03'), true);
  assert.equal(isPasswordDerivedFromBirthDate('StaffStrong#2026', '1990-02-03'), false);

  const dobRes = validateStaffCredentialStrength('03021990');
  assert.equal(dobRes.valid, false);
  assert.equal(dobRes.code, 'DOB_PASSWORD_FORBIDDEN');

  const shortRes = validateStaffCredentialStrength('Abc123');
  assert.equal(shortRes.valid, false);
  assert.equal(shortRes.code, 'WEAK_PASSWORD');

  const noDigitRes = validateStaffCredentialStrength('OnlyLettersPass');
  assert.equal(noDigitRes.valid, false);
  assert.equal(noDigitRes.code, 'WEAK_PASSWORD');

  const okRes = validateStaffCredentialStrength('LinhStrong#2026', {
    email: 'linh.kt@lsstudio.com',
  });
  assert.equal(okRes.valid, true);
});

test('validateStaffProvisionForm enforces name, constrained email, createdDate, strong optional tempPassword, and non-KH role', () => {
  assert.equal(
    validateStaffProvisionForm({
      name: 'A',
      email: 'a.kt@lsstudio.com',
      role: 'KT',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'wrong@lsstudio.com',
      role: 'KT',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'linh.acc@lsstudio.com',
      role: 'KT',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'linh.kt@lsstudio.com',
      role: 'KT',
      createdDate: '2026-02-30',
    }).valid,
    false,
  );
  // Rejects 8-digit DOB password
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'linh.kt@lsstudio.com',
      role: 'KT',
      temporaryPassword: '03021990',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'linh.kh@lsstudio.com',
      role: 'KH',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  // Accepts auto-generated (omitted) temporary password
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Văn An',
      email: 'an.acc@lsstudio.com',
      role: 'ACC',
      createdDate: '2026-11-25',
    }).valid,
    true,
  );
  // Accepts strong temporary password
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Văn An',
      email: 'an.acc@lsstudio.com',
      role: 'ACC',
      temporaryPassword: generateTemporaryStaffPassword(14),
      createdDate: '2026-11-25',
    }).valid,
    true,
  );
  assert.equal(isValidDateInputValue('2026-11-25'), true);
  assert.equal(formatCreatedDateLabel('2026-11-25', 'VN'), '25/11/2026');
});

test('validateStaffSelfPasswordChange enforces strong new password rejecting DOB/same password', () => {
  assert.equal(
    validateStaffSelfPasswordChange({
      currentPassword: 'TempInit#2026A',
      newPassword: 'TempInit#2026A',
      confirmPassword: 'TempInit#2026A',
      lang: 'VN',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffSelfPasswordChange({
      currentPassword: 'TempInit#2026A',
      newPassword: '03021990',
      confirmPassword: '03021990',
      lang: 'VN',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffSelfPasswordChange({
      currentPassword: 'TempInit#2026A',
      newPassword: 'onlyletters',
      confirmPassword: 'onlyletters',
      lang: 'VN',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffSelfPasswordChange({
      currentPassword: 'TempInit#2026A',
      newPassword: 'AnMoi2026!',
      confirmPassword: 'Mismatch2026!',
      lang: 'VN',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffSelfPasswordChange({
      currentPassword: 'TempInit#2026A',
      newPassword: 'AnMoi2026!',
      confirmPassword: 'AnMoi2026!',
      email: 'an.acc@lsstudio.com',
      lang: 'VN',
    }).valid,
    true,
  );
});

test('generateReadableStaffPasscode creates high-entropy CSPRNG temporary passwords passing strength rules', () => {
  const code = generateReadableStaffPasscode('KT');
  assert.ok(code.length >= 12);
  assert.equal(validateStaffCredentialStrength(code).valid, true);
  const second = generateReadableStaffPasscode('ACC');
  assert.notEqual(code, second);
});

test('formatProvisionedCredentialsNote includes one-time credentials without birthDate in VN and ENG', () => {
  const vnNote = formatProvisionedCredentialsNote(
    {
      name: 'Nguyễn Minh Linh',
      email: 'linh.kt@lsstudio.com',
      role: 'KT',
      createdAt: '2026-11-25',
    },
    { temporaryPassword: 'Lp#Temp92Km4!Xq', inviteToken: 'inv_tok_abc123' },
    'VN',
  );
  assert.ok(vnNote.includes('linh.kt@lsstudio.com'));
  assert.ok(vnNote.includes('Lp#Temp92Km4!Xq'));
  assert.ok(vnNote.includes('inv_tok_abc123'));
  assert.ok(vnNote.includes('Kỹ thuật'));
  assert.ok(vnNote.includes('25/11/2026'));

  const engNote = formatProvisionedCredentialsNote(
    {
      name: 'Lan Phạm',
      email: 'pham.acc@lsstudio.com',
      role: 'ACC',
      createdAt: '2026-11-25',
    },
    { temporaryPassword: 'Lp#Temp92Km4!Xq', inviteToken: 'inv_tok_xyz789' },
    'ENG',
  );
  assert.ok(engNote.includes('pham.acc@lsstudio.com'));
  assert.ok(engNote.includes('Lp#Temp92Km4!Xq'));
  assert.ok(engNote.includes('inv_tok_xyz789'));
  assert.ok(engNote.includes('ACC'));
  assert.ok(engNote.includes('2026-11-25'));
});
