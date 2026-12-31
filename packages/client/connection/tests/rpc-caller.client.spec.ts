/** Browser RPC caller: correlation, and sharing one in-flight read-only request. */

import { describe, expect, it, vi } from 'vitest'
import { createWebConnectionRpc } from '../src/client/rpc.ts'
import type { RpcFetch } from '../src/client/rpc.ts'

/** Build a transport that answers each request with a fresh correlated envelope. */
function answering(handler?: (body: string) => void): RpcFetch {
  return async (_input, init) => {
    const body = String(init.body)
    handler?.(body)
    const parsed = JSON.parse(body) as { rpcId: string }
    return new Response(JSON.stringify({
      type: 'server-response',
      rpcId: parsed.rpcId,
      result: { ok: true, value: { echoed: JSON.parse(body).method } },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
}

/** One macrotask, so both callers sit in the same in-flight window. */
const tick = () => new Promise(resolve => setTimeout(resolve, 0))

describe('web Connection RPC caller', () => {
  it('shares one in-flight read-only request between concurrent identical callers', async () => {
    const fetchMock = vi.fn<RpcFetch>((input, init) => tick().then(() => answering()(input, init)))
    const rpc = createWebConnectionRpc(fetchMock)

    const [first, second] = await Promise.all([
      rpc.call('/api', 'models/catalog', { args: {} }),
      rpc.call('/api', 'models/catalog', { args: {} }),
    ])

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(first).toEqual({ ok: true, value: { echoed: 'models/catalog' } })
    expect(second).toEqual(first)
  })

  it('never shares a mutating request, and reads again once the first settles', async () => {
    const fetchMock = vi.fn<RpcFetch>((input, init) => answering()(input, init))
    const rpc = createWebConnectionRpc(fetchMock)

    await Promise.all([
      rpc.call('/api', 'session/prompt', { args: {} }),
      rpc.call('/api', 'session/prompt', { args: {} }),
    ])
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await rpc.call('/api', 'models/catalog', { args: {} })
    await rpc.call('/api', 'models/catalog', { args: {} })
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('keeps different read-only payloads apart and honours each waiter’s cancellation', async () => {
    const fetchMock = vi.fn<RpcFetch>((input, init) => tick().then(() => answering()(input, init)))
    const rpc = createWebConnectionRpc(fetchMock)

    await Promise.all([
      rpc.call('/api', 'credentials/describe', { args: { name: 'a' } }),
      rpc.call('/api', 'credentials/describe', { args: { name: 'b' } }),
    ])
    expect(fetchMock).toHaveBeenCalledTimes(2)

    const aborted = new AbortController()
    aborted.abort()
    await expect(rpc.call('/api', 'models/catalog', { args: {} }, aborted.signal)).rejects.toThrow()
  })
})
