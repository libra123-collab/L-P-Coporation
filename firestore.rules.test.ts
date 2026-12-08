import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesSource = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('firestore.rules enforces Zero-Trust Eight Pillars baseline invariants', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2';/);
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /isValidId\(userId\)/);
  assert.match(rulesSource, /isValidUserProfile\(incoming\(\), userId\)/);
  assert.match(rulesSource, /isValidWorkspaceRecord\(incoming\(\), userId\)/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesSource, /existing\(\)\.status != 'completed'/);
  assert.match(rulesSource, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
  assert.match(rulesSource, /exists\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)/);
  assert.match(rulesSource, /isUserActive\(userId\)/);
  assert.match(rulesSource, /match \/admins\/\{userId\}[\s\S]*allow create, update, delete: if false;/);
  assert.doesNotMatch(rulesSource, /hyperlibra6@gmail\.com/);
  assert.doesNotMatch(rulesSource, /allow\s+(read|write)\s*:\s*if\s+true/);
});
