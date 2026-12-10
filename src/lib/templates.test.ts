import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TEMPLATE_ID,
  DEFAULT_VISITOR_TEMPLATE,
  VISITOR_TEMPLATES,
  getContrastInkColor,
  normalizePageBranding,
} from './templates.ts';

test('only one unified visitor page template is configured', () => {
  assert.equal(VISITOR_TEMPLATES.length, 1);
  assert.equal(VISITOR_TEMPLATES[0].id, DEFAULT_TEMPLATE_ID);
  assert.equal(VISITOR_TEMPLATES[0].id, DEFAULT_VISITOR_TEMPLATE.id);
});

test('normalizePageBranding locks layout and surface tokens while preserving logo and accent colors', () => {
  const normalized = normalizePageBranding({
    primaryColor: '#1E293B',
    accentColor: '#059669',
    pageBackground: '#000000',
    cardBackground: '#121212',
    textColor: '#EEEEEE',
    headingFont: 'Playfair Display',
    buttonStyle: 'square',
    cardRadius: 'sm',
    logoInitials: 'ab',
    logoUrl: 'data:image/png;base64,AAA',
    coverImage: 'https://example.com/cover.jpg',
  });

  assert.equal(normalized.primaryColor, '#1E293B');
  assert.equal(normalized.accentColor, '#059669');
  assert.equal(normalized.logoInitials, 'AB');
  assert.equal(normalized.logoUrl, 'data:image/png;base64,AAA');
  assert.equal(normalized.pageBackground, DEFAULT_VISITOR_TEMPLATE.pageBackground);
  assert.equal(normalized.cardBackground, DEFAULT_VISITOR_TEMPLATE.cardBackground);
  assert.equal(normalized.textColor, DEFAULT_VISITOR_TEMPLATE.textColor);
  assert.equal(normalized.headingFont, 'Fraunces');
  assert.equal(normalized.buttonStyle, 'rounded');
  assert.equal(normalized.cardRadius, 'lg');
  assert.equal('coverImage' in normalized, false);
});

test('getContrastInkColor chooses legible ink for light and dark accent colors', () => {
  assert.equal(getContrastInkColor('#0B1324'), '#FFFFFF');
  assert.equal(getContrastInkColor('#2563EB'), '#FFFFFF');
  assert.equal(getContrastInkColor('#FACC15'), '#0F172A');
  assert.equal(getContrastInkColor('#FFFFFF'), '#0F172A');
});
