import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createServer } from 'vite'

test('Vite denies sensitive files even when import queries are appended', { timeout: 30_000 }, async () => {
  // Hosted Windows os.tmpdir() can contain an 8.3 alias (for example RUNNER~1).
  // Vite deliberately denies paths containing '~'; use the canonical CI temp
  // directory so the public-file control tests serving, rather than that guard.
  const temporaryDirectory = await realpath(process.env.RUNNER_TEMP || os.tmpdir())
  const root = await mkdtemp(path.join(temporaryDirectory, 'pusula-vite-security-'))
  const marker = 'PUSULA_PRIVATE_FIXTURE_MUST_NOT_BE_SERVED'
  let server

  try {
    await writeFile(path.join(root, '.env'), `PRIVATE_FIXTURE=${marker}\n`)
    await writeFile(path.join(root, 'public.txt'), 'public fixture')
    server = await createServer({
      configFile: false,
      root,
      logLevel: 'silent',
      server: {
        host: '127.0.0.1',
        port: 0,
        fs: { allow: [root], deny: ['.env'] },
      },
    })
    await server.listen()
    const address = server.httpServer.address()
    assert.ok(address && typeof address !== 'string')
    const origin = `http://127.0.0.1:${address.port}`
    const publicResponse = await fetch(`${origin}/public.txt`, { signal: AbortSignal.timeout(5_000) })
    assert.equal(publicResponse.status, 200, `public control must be served from ${root}`)
    assert.equal(await publicResponse.text(), 'public fixture')

    for (const query of ['', '?raw', '?import&raw', '?import&url&inline']) {
      const response = await fetch(`${origin}/.env${query}`, { signal: AbortSignal.timeout(5_000) })
      const body = await response.text()
      assert.equal(response.status, 403, `sensitive file must be denied with ${query || 'no query'}`)
      assert.equal(body.includes(marker), false, 'a denied response must not disclose the fixture')
    }
  } finally {
    if (server) await server.close()
    assert.equal(path.dirname(path.resolve(root)), temporaryDirectory, 'cleanup must stay in the temporary directory')
    assert.ok(path.basename(root).startsWith('pusula-vite-security-'), 'cleanup must target this test fixture')
    await rm(root, { recursive: true, force: true })
  }
})
