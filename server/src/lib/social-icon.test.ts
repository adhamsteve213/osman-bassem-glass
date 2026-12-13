import assert from 'node:assert/strict'
import test from 'node:test'
import { detectSocialIcon } from './social-icon.js'

test('detects supported social platforms from their actual hostnames', () => {
  assert.equal(detectSocialIcon('https://www.instagram.com/bassemglass'), 'instagram')
  assert.equal(detectSocialIcon('https://youtu.be/example'), 'youtube')
  assert.equal(detectSocialIcon('https://notinstagram.com/example'), 'link')
})

test('falls back to a generic link for unsafe or malformed URLs', () => {
  assert.equal(detectSocialIcon('javascript:alert(1)'), 'link')
  assert.equal(detectSocialIcon('not a url'), 'link')
})
