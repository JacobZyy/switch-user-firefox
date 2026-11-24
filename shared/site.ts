const TARGET_HOST = 'zhuanzhuan.com'
export const TARGET_SITE_MATCH_PATTERN = `*://*.${TARGET_HOST}/*`

export function isSupportedHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/\.$/, '')
  return normalized === TARGET_HOST || normalized.endsWith(`.${TARGET_HOST}`)
}

export function getSupportedUrl(value: string): URL | undefined {
  let url: URL
  try {
    url = new URL(value)
  }
  catch {
    return
  }

  if (['http:', 'https:'].includes(url.protocol) && isSupportedHostname(url.hostname))
    return url
}
