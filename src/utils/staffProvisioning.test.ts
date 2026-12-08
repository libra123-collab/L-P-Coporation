import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConstrainedStaffEmail,
  extractLastNameEmailSlug,
  formatBirthDateLabel,
  formatBirthDateTo8DigitPassword,
  formatCreatedDateLabel,
  formatProvisionedCredentialsNote,
  generateReadableStaffPasscode,
  getProvisionableStaffRoles,
  isValidDateInputValue,
  normalizeBirthDateInput,
  validateStaffBirthDatePassword,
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

test('birthDate normalization and 8-digit DDMMYYYY password derivation handle 03/02/1990 -> 03021990', () => {
  const refNow = new Date(Date.UTC(2026, 11, 3));
  assert.equal(normalizeBirthDateInput('1990-02-03', refNow), '1990-02-03');
  assert.equal(normalizeBirthDateInput('03/02/1990', refNow), '1990-02-03');
  assert.equal(normalizeBirthDateInput('03-02-1990', refNow), '1990-02-03');
  assert.equal(normalizeBirthDateInput('1990-02-30', refNow), null);
  assert.equal(normalizeBirthDateInput('2099-01-01', refNow), null);

  assert.equal(formatBirthDateTo8DigitPassword('1990-02-03', refNow), '03021990');
  assert.equal(formatBirthDateTo8DigitPassword('03/02/1990', refNow), '03021990');
  assert.equal(formatBirthDateLabel('1990-02-03', 'VN'), '03/02/1990');

  assert.equal(validateStaffBirthDatePassword('03021990', '1990-02-03', refNow).valid, true);
  assert.equal(validateStaffBirthDatePassword('03021990', '03/02/1990', refNow).valid, true);
  assert.equal(validateStaffBirthDatePassword('12345678', '1990-02-03', refNow).valid, false);
  assert.equal(validateStaffBirthDatePassword('KeToan2026!', '1990-02-03', refNow).valid, false);
  assert.equal(validateStaffBirthDatePassword('03021990', '', refNow).valid, false);
});

test('validateStaffProvisionForm enforces name, constrained email, createdDate, birthDate 8-digit password, and non-KH role', () => {
  assert.equal(
    validateStaffProvisionForm({
      name: 'A',
      email: 'a.kt@lsstudio.com',
      birthDate: '1990-02-03',
      password: '03021990',
      role: 'KT',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'wrong@lsstudio.com',
      birthDate: '1990-02-03',
      password: '03021990',
      role: 'KT',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'linh.acc@lsstudio.com',
      birthDate: '1990-02-03',
      password: '03021990',
      role: 'KT',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'linh.kt@lsstudio.com',
      birthDate: '1990-02-03',
      password: '03021990',
      role: 'KT',
      createdDate: '2026-02-30',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'linh.kt@lsstudio.com',
      birthDate: '1990-02-03',
      password: 'Password123',
      role: 'KT',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'linh.kt@lsstudio.com',
      birthDate: '1990-02-03',
      password: '04021990',
      role: 'KT',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Minh Linh',
      email: 'linh.kh@lsstudio.com',
      birthDate: '1990-02-03',
      password: '03021990',
      role: 'KH',
      createdDate: '2026-11-25',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffProvisionForm({
      name: 'Nguyễn Văn An',
      email: 'an.acc@lsstudio.com',
      birthDate: '1990-02-03',
      password: '03021990',
      role: 'ACC',
      createdDate: '2026-11-25',
    }).valid,
    true,
  );
  assert.equal(isValidDateInputValue('2026-11-25'), true);
  assert.equal(formatCreatedDateLabel('2026-11-25', 'VN'), '25/11/2026');
});

test('validateStaffSelfPasswordChange enforces strong new password different from current DOB password', () => {
  assert.equal(
    validateStaffSelfPasswordChange({
      currentPassword: '03021990',
      newPassword: '03021990',
      confirmPassword: '03021990',
      lang: 'VN',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffSelfPasswordChange({
      currentPassword: '03021990',
      newPassword: 'onlyletters',
      confirmPassword: 'onlyletters',
      lang: 'VN',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffSelfPasswordChange({
      currentPassword: '03021990',
      newPassword: 'AnMoi2026!',
      confirmPassword: 'Mismatch2026!',
      lang: 'VN',
    }).valid,
    false,
  );
  assert.equal(
    validateStaffSelfPasswordChange({
      currentPassword: '03021990',
      newPassword: 'AnMoi2026!',
      confirmPassword: 'AnMoi2026!',
      lang: 'VN',
    }).valid,
    true,
  );
});

test('generateReadableStaffPasscode creates role-prefixed passwords >= 10 chars', () => {
  const code = generateReadableStaffPasscode('KT');
  assert.ok(code.startsWith('KT-'));
  assert.ok(code.length >= 10);
  const second = generateReadableStaffPasscode('ACC');
  assert.ok(second.startsWith('ACC-'));
  assert.notEqual(code, second);
});

test('formatProvisionedCredentialsNote includes employee email, birthDate, password, role, and createdAt in VN and ENG', () => {
  const vnNote = formatProvisionedCredentialsNote(
    {
      name: 'Nguyễn Minh Linh',
      email: 'linh.kt@lsstudio.com',
      role: 'KT',
      birthDate: '1990-02-03',
      createdAt: '2026-11-25',
    },
    '03021990',
    'VN',
  );
  assert.ok(vnNote.includes('linh.kt@lsstudio.com'));
  assert.ok(vnNote.includes('03/02/1990'));
  assert.ok(vnNote.includes('03021990'));
  assert.ok(vnNote.includes('Kỹ thuật'));
  assert.ok(vnNote.includes('25/11/2026'));

  const engNote = formatProvisionedCredentialsNote(
    {
      name: 'Lan Phạm',
      email: 'pham.acc@lsstudio.com',
      role: 'ACC',
      birthDate: '1992-08-15',
      createdAt: '2026-11-25',
    },
    '15081992',
    'ENG',
  );
  assert.ok(engNote.includes('pham.acc@lsstudio.com'));
  assert.ok(engNote.includes('1992-08-15'));
  assert.ok(engNote.includes('15081992'));
  assert.ok(engNote.includes('ACC'));
  assert.ok(engNote.includes('2026-11-25'));
});
