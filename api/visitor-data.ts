import type { IncomingMessage, ServerResponse } from 'node:http'
import { get } from 'node:https'
import { buffer } from 'node:stream/consumers'

export default async function proxyVisitorData(
  request: IncomingMessage,
  response: ServerResponse
) {
  response.setHeader('Cache-Control', 'no-store')

  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET' }).end()
    return
  }

  const timeout = AbortSignal.timeout(10_000)
  const client = new AbortController()
  response.once('close', () => {
    if (!response.writableFinished) client.abort()
  })

  try {
    const upstream = await new Promise<IncomingMessage>((resolve, reject) => {
      get(
        'https://music.youtube.com/sw.js_data',
        { maxHeaderSize: 64 * 1024, signal: AbortSignal.any([timeout, client.signal]) },
        resolve
      ).once('error', reject)
    })

    if (upstream.statusCode !== 200) {
      upstream.destroy()
      response.writeHead(502).end()
      return
    }

    const body = await buffer(upstream)
    if (response.destroyed) return

    response.setHeader('Content-Type', upstream.headers['content-type'] ?? 'application/json')
    const encoding = upstream.headers['content-encoding']
    if (encoding) response.setHeader('Content-Encoding', encoding)
    response.writeHead(200).end(body)
  } catch (error) {
    if (response.destroyed) return

    console.warn('Visitor data proxy:', error)
    response.writeHead(timeout.aborted ? 504 : 502).end()
  }
}
