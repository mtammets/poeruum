export const DEFAULT_LIFT_LED = Object.freeze({
  version: 1, revision: 0, mode: 'visual', brandName: 'Poeruum',
  message: 'RUUM ON SINU', website: 'POERUUM.EE',
  primary: '#265f43', accent: '#e5f25a', logoUrl: '',
});

// Only public artwork settings travel to either display. No admin identity,
// storage credentials or other mall/player settings belong in this payload.
export function parseLiftLedSettings(value) {
  if (!value || value.version !== 1 || !Number.isSafeInteger(value.revision) || value.revision < 0
    || !['visual', 'brand', 'off'].includes(value.mode)) throw Error('Invalid lift LED settings');
  const result = { version: 1, revision: value.revision, mode: value.mode };
  for (const [field, max] of [['brandName', 40], ['message', 60], ['website', 60], ['logoUrl', 1000]]) {
    if (typeof value[field] !== 'string' || value[field].length > max || /[\u0000-\u001f]/.test(value[field])) throw Error('Invalid lift artwork');
    result[field] = value[field].trim();
  }
  for (const field of ['primary', 'accent']) {
    if (!/^#[a-fA-F0-9]{6}$/.test(value[field] || '')) throw Error('Invalid lift color');
    result[field] = value[field];
  }
  if (result.logoUrl) {
    const url = new URL(result.logoUrl);
    if (url.protocol !== 'https:' || url.username || url.password) throw Error('Invalid lift logo');
  }
  if (!result.brandName || !result.message) throw Error('Missing lift brand');
  return result;
}
