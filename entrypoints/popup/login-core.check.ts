import {
  extractSessionCredential,
  isSupportedHostname,
  parseBatchUids,
  parseImportedAccounts,
  parsePpuUid,
  parseResponseCode,
  retentionExpiresAt,
  serializeAccounts,
} from './login-core.ts'

function assert(condition: unknown, message: string): asserts condition {
  if (!condition)
    throw new Error(message)
}

function assertThrows(run: () => unknown, expectedMessage: string): void {
  try {
    run()
  }
  catch (error) {
    assert(error instanceof Error, 'Expected an Error instance')
    assert(error.message.includes(expectedMessage), `Expected error containing "${expectedMessage}"`)
    return
  }

  throw new Error(`Expected error containing "${expectedMessage}"`)
}

assert(isSupportedHostname('zhuanzhuan.com'), 'Apex domain should be supported')
assert(isSupportedHostname('qa.zhuanzhuan.com'), 'Subdomain should be supported')
assert(isSupportedHostname('QA.ZHUANZHUAN.COM.'), 'Hostname comparison should normalize case and trailing dot')
assert(!isSupportedHostname('evilzhuanzhuan.com'), 'Suffix lookalike must be rejected')
assert(!isSupportedHostname('zhuanzhuan.com.evil.test'), 'Parent-domain lookalike must be rejected')

const batch = parseBatchUids(' 1001,1002，1001\n 1003 \n')
assert(JSON.stringify(batch) === JSON.stringify(['1001', '1002', '1003']), 'Batch parsing should trim and deduplicate')

assert(parsePpuUid('TOKEN=abc&UID=9001&TYPE=qa') === '9001', 'PPU UID should be parsed by field name')
assert(parsePpuUid('UID=9001&TYPE=qa') === '9001', 'PPU UID should not depend on field position')
assert(parsePpuUid('TOKEN=abc') === null, 'Missing UID should return null')
assert(extractSessionCredential('PPU=TOKEN=abc&UID=9001; Path=/') === 'TOKEN=abc&UID=9001', 'PPU credential extraction failed')
assertThrows(() => extractSessionCredential('uid=9001; Path=/'), '无效 PPU')

assert(parseResponseCode(0) === 0, 'Numeric zero response code should be accepted')
assert(parseResponseCode('0') === 0, 'String zero response code should be accepted')
assert(parseResponseCode(null) === null, 'Null response code must be rejected')
assert(parseResponseCode(false) === null, 'Boolean response code must be rejected')
assert(parseResponseCode('') === null, 'Empty response code must be rejected')

const now = 1_700_000_000_000
assert(retentionExpiresAt(false, now) === now + 2 * 24 * 60 * 60 * 1000, 'Normal retention should be two days')
assert(retentionExpiresAt(true, now) === now + 7 * 24 * 60 * 60 * 1000, 'Resident retention should be seven days')

const imported = parseImportedAccounts(JSON.stringify({
  9001: {
    uid: '9001',
    nickname: 'QA Guest',
    ppu: 'secret-must-not-survive',
    resident: true,
    expires: now,
  },
}))
assert(imported.length === 1, 'One legacy account should be imported')
assert(imported[0]?.expiresAt === now, 'Legacy expires should normalize to expiresAt')
assert(imported[0]?.addedAt === 0, 'Missing addedAt should normalize safely')

const exported = serializeAccounts(imported)
assert(!exported.includes('secret-must-not-survive'), 'Export must strip credentials')
assert(!exported.includes('"ppu"'), 'Export must not contain a PPU field')
assert(exported.includes('"expiresAt"'), 'Export should use the normalized expiry field')

assertThrows(
  () => parseImportedAccounts('{"9001":{"uid":"different","expires":1700000000000}}'),
  'uid 与键名不匹配',
)
