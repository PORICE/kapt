import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WHATSAPP_TEMPLATE,
  WHATSAPP_TEMPLATE_PRESETS,
  findUnknownWhatsappVariables,
  insertTemplateToken,
  renderWhatsappTemplate,
} from './whatsappTemplates';

test('renderWhatsappTemplate interpolates booth scan variables with workspace context', () => {
  const rendered = renderWhatsappTemplate(DEFAULT_WHATSAPP_TEMPLATE, {
    visitorName: 'Grace Njeri',
    companyName: 'Kapt Systems',
    eventName: 'Nairobi Tech Week',
    boothNumber: 'Hall B · C-04',
    resourceName: 'Enterprise Spec Sheet',
    resourceLink: 'https://kapt.app/r/KP-901',
    refCode: 'KP-901',
  });

  assert.match(rendered, /Grace Njeri/);
  assert.match(rendered, /Kapt Systems/);
  assert.match(rendered, /Nairobi Tech Week/);
  assert.match(rendered, /Hall B · C-04/);
  assert.match(rendered, /Enterprise Spec Sheet/);
  assert.match(rendered, /https:\/\/kapt\.app\/r\/KP-901/);
  assert.match(rendered, /KP-901/);
});

test('insertTemplateToken inserts variable cleanly at cursor position with smart spacing', () => {
  const { nextText, nextCursor } = insertTemplateToken('Hello, welcome to our stand!', '{{visitor_name}}', 5, 5);
  assert.equal(nextText, 'Hello {{visitor_name}}, welcome to our stand!');
  assert.equal(nextCursor, 'Hello {{visitor_name}}'.length);
});

test('findUnknownWhatsappVariables detects unsupported placeholders and presets stay valid', () => {
  for (const preset of WHATSAPP_TEMPLATE_PRESETS) {
    assert.deepEqual(findUnknownWhatsappVariables(preset.body), []);
  }
  assert.deepEqual(
    findUnknownWhatsappVariables('Hi {{visitor_name}}, check {{unknown_field}} and {{bad}}'),
    ['{{unknown_field}}', '{{bad}}']
  );
});
