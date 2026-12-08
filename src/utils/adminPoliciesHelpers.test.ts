import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POLICY_DEFINITIONS,
  applyPolicyFieldUpdate,
  buildPolicyViewModels,
  getServiceGroupLabel,
  normalizeCatalogServiceItem,
  parseCatalogPriceInput,
  summarizePolicyRule,
} from './adminPoliciesHelpers';
import { formatMoney } from '../services/workflowService';

test('formatMoney never emits NaN VND and normalizeCatalogServiceItem fills safe fallback pricing', () => {
  assert.equal(formatMoney(Number.NaN, 'VND'), '0 VND');
  assert.equal(formatMoney(8_000_000, 'VND'), '8.000.000 VND');
  assert.equal(formatMoney(15000, 'USD'), '$150.00 USD');

  const legacyBrokenService = normalizeCatalogServiceItem({
    code: 'SRV-MGMT-01',
    group: 'management_support',
    name: 'Hỗ trợ quản lý tiến độ',
    description: 'Quản lý dự án',
    baseCurrency: undefined as unknown as 'VND',
    basePriceMinor: undefined as unknown as number,
    active: true,
    version: 1,
  });

  assert.equal(legacyBrokenService.baseCurrency, 'VND');
  assert.equal(legacyBrokenService.basePriceMinor, 12_000_000);
  assert.equal(formatMoney(legacyBrokenService.basePriceMinor, legacyBrokenService.baseCurrency), '12.000.000 VND');
});

test('getServiceGroupLabel and parseCatalogPriceInput handle 3 core L&P service groups cleanly', () => {
  assert.equal(getServiceGroupLabel('design_support', 'VN'), 'Hỗ trợ Thiết kế & Kiến trúc');
  assert.equal(getServiceGroupLabel('document_security', 'ENG'), 'Document Vault & Security');
  assert.equal(parseCatalogPriceInput('8.000.000 VND'), 8_000_000);
  assert.equal(parseCatalogPriceInput('abc'), 0);
});

test('buildPolicyViewModels always renders all 8 governance policies with clear bullets even before DB seed', () => {
  const unseeded = buildPolicyViewModels([], undefined, 'VN');
  assert.equal(unseeded.length, POLICY_DEFINITIONS.length);
  assert.equal(unseeded.length, 8);
  assert.equal(unseeded.every((item) => item.configured === false), true);
  assert.equal(unseeded[0].ruleBullets.length >= 2, true);
  assert.match(unseeded[0].ruleBullets[0], /50%/);

  const configured = buildPolicyViewModels(
    [
      {
        policyKey: 'deposit_funding_rule',
        version: 3,
        active: true,
        isDemoSeed: false,
        values: {
          minimumDepositPercent: 35,
          allowZeroDepositException: false,
          requireAdminExceptionForBelowPercent: true,
        },
      },
    ],
    undefined,
    'VN',
  );
  const deposit = configured.find((p) => p.meta.policyKey === 'deposit_funding_rule');
  assert.ok(deposit);
  assert.equal(deposit.configured, true);
  assert.equal(deposit.version, 3);
  assert.match(deposit.ruleBullets[0], /35%/);
});

test('applyPolicyFieldUpdate clamps numeric, converts MB to bytes, and parses role lists safely', () => {
  const secMeta = POLICY_DEFINITIONS.find((p) => p.policyKey === 'document_security_policy')!;
  const mbField = secMeta.fields.find((f) => f.key === 'maxFileSizeBytes')!;
  const ttlField = secMeta.fields.find((f) => f.key === 'signedUrlTtlSec')!;

  const afterMb = applyPolicyFieldUpdate(secMeta.defaultValues, mbField, '25');
  assert.equal(afterMb.maxFileSizeBytes, 25 * 1024 * 1024);

  const afterTtlClamped = applyPolicyFieldUpdate(afterMb, ttlField, '5');
  assert.equal(afterTtlClamped.signedUrlTtlSec, 30);

  const summary = summarizePolicyRule('document_security_policy', afterTtlClamped, 'ENG');
  assert.match(summary[0], /25 MB/);
  assert.match(summary[0], /30 seconds/);

  const authMeta = POLICY_DEFINITIONS.find((p) => p.policyKey === 'approval_hierarchy')!;
  const rolesField = authMeta.fields.find((f) => f.key === 'exceptionApproverRoles')!;
  const afterRoles = applyPolicyFieldUpdate(authMeta.defaultValues, rolesField, 'ad, acc ');
  assert.deepEqual(afterRoles.exceptionApproverRoles, ['AD', 'ACC']);
});
