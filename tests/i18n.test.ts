import assert from 'node:assert/strict';
import test from 'node:test';
import enMessages from '../src/i18n/en.json' with { type: 'json' };
import thMessages from '../src/i18n/th.json' with { type: 'json' };
import { translator } from '../src/i18n/translator.ts';

const en = translator('en', enMessages);
const th = translator('th', thMessages);

test('English and Thai labels and date locales are independent', () => {
  assert.equal(th('Sign In'), 'เข้าสู่ระบบ');
  assert.equal(en('Sign In'), 'Sign In');
  assert.equal(en('กล่องงานอนุมัติ'), 'Approval inbox');
  assert.equal(th('APPROVED'), 'อนุมัติแล้ว');
  assert.equal(en('ผู้ตรวจสอบ'), 'Reviewer');
  assert.equal(en.locale, 'en-GB');
  assert.equal(th.locale, 'th-TH');
});

test('API responses and UI templates preserve file names and numbers', () => {
  const name = 'ฝ่ายบุคคล {1}.pdf';
  const expected = '“ฝ่ายบุคคล {1}.pdf” must not exceed 10 MB.';
  assert.equal(en('ไฟล์ “{0}” ต้องไม่เกิน {1} MB', name, 10), expected);
  assert.equal(en.message('ไฟล์ “ฝ่ายบุคคล {1}.pdf” ต้องไม่เกิน 10 MB'), expected);
  assert.equal(en.message('กรุณาเลือกผู้รับ Memo อย่างน้อย 1 คน'), 'Select at least one recipient.');
  assert.equal(en('HR-001'), 'HR-001');
  assert.equal(th('constructor'), 'constructor');
});

test('catalogs contain nonempty translations with the same placeholders', () => {
  const tokens = (text: string) => (text.match(/\{\d+\}/g) ?? []).sort();
  for (const catalog of [enMessages, thMessages]) {
    for (const [key, value] of Object.entries(catalog)) {
      assert.ok(value.trim(), key);
      assert.deepEqual(tokens(value), tokens(key), key);
    }
  }
});
