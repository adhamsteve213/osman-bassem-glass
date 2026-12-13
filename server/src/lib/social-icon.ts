const domainIcons: Array<[RegExp, string]> = [
  [/(^|\.)instagram\.com$/i, 'instagram'],
  [/(^|\.)facebook\.com$/i, 'facebook'],
  [/(^|\.)tiktok\.com$/i, 'tiktok'],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/i, 'youtube'],
  [/(^|\.)x\.com$|(^|\.)twitter\.com$/i, 'x'],
  [/(^|\.)linkedin\.com$/i, 'linkedin'],
  [/(^|\.)pinterest\.com$/i, 'pinterest'],
  [/(^|\.)wa\.me$|(^|\.)whatsapp\.com$/i, 'whatsapp'],
  [/(^|\.)t\.me$|(^|\.)telegram\.org$/i, 'telegram'],
]

export function detectSocialIcon(value: string): string {
  try {
    const url = new URL(value)
    if (!['https:', 'http:'].includes(url.protocol)) return 'link'
    return domainIcons.find(([pattern]) => pattern.test(url.hostname))?.[1] ?? 'link'
  } catch {
    return 'link'
  }
}
