/**
 * Detecting the live room that belongs to the signed-in account.
 *
 * The Host resolves it rather than the page: both calls that answer
 * "which room is mine" carry the login cookie, and the cookie never crosses
 * to the page. The page asks once per menu open and receives a room number,
 * which is the same division every other upstream call in this plugin
 * already uses.
 *
 * The cache is keyed by the session token, because a room number belongs to
 * an account and an account is identified by its session. Keying on
 * `SESSDATA` needs no invalidation of its own: a QR sign-in, a renewal, a
 * credential-source switch and a hand-edited refs value all produce a
 * different token and therefore miss, while a page reload or a reopened
 * menu reuses the answer without spending an upstream call. A no-room
 * answer is held briefly rather than forever, because an account can open a
 * room after the first ask, and a failure is not held at all, so the next
 * menu open is a true retry.
 */

import { BiliError, buildCookie, cookieValue } from './credentials.ts'
import { UA } from './bili.ts'

/** The endpoint that names the signed-in account. */
const NAV_URL = 'https://api.bilibili.com/x/web-interface/nav'

/** The endpoint that reports an anchor's own room, keyed by uid. */
const MASTER_URL = 'https://api.live.bilibili.com/live_user/v1/Master/info'

/** How long a no-room answer stands before the account is asked again, in ms. */
const NO_ROOM_TTL_MS = 5 * 60 * 1000

/** What one detection concluded. `error` describes one network moment, not the account. */
export type OwnRoomResult =
  | { readonly state: 'ok'; readonly roomId: number; readonly uname: string }
  | { readonly state: 'signed-out' }
  | { readonly state: 'no-room' }
  | { readonly state: 'error'; readonly message: string }

/** One cached answer plus the deadline that ends a cached failure. */
interface CacheEntry {
  readonly result: OwnRoomResult
  /** 0 while the answer never expires, otherwise the epoch ms it dies at. */
  readonly expiresAt: number
}

/** Answers this process has already given, keyed by the session token. */
const cache = new Map<string, CacheEntry>()

/**
 * Store one answer under its session key.
 *
 * `ok` and `signed-out` describe the account and outlive any number of menu
 * opens. A no-room answer describes the account too, but the account can
 * open a room after the first ask, so it is held for the TTL only. An error
 * describes one network moment and is not stored at all, which is what makes
 * the next menu open a true retry.
 *
 * @param session - the `SESSDATA` the answer was derived from, '' when none exists.
 * @param result - what the detection concluded.
 * @returns the same result, for a caller that returns it directly.
 */
function remember(session: string, result: OwnRoomResult): OwnRoomResult {
  if (result.state === 'error') {
    cache.delete(session)
    return result
  }
  cache.set(session, {
    result,
    expiresAt: result.state === 'no-room' ? Date.now() + NO_ROOM_TTL_MS : 0,
  })
  return result
}

/**
 * Ask `nav` who the cookie belongs to.
 *
 * @param cookie - the Cookie header carrying the session.
 * @param timeoutMs - request budget.
 * @returns the account id and name, or null when the session is not accepted.
 * @throws {BiliError} when the response cannot be read.
 */
async function accountMid(
  cookie: string,
  timeoutMs: number,
): Promise<{ mid: number; uname: string } | null> {
  const response = await fetch(NAV_URL, {
    headers: { 'User-Agent': UA, Referer: 'https://www.bilibili.com/', Cookie: cookie },
    signal: AbortSignal.timeout(timeoutMs),
  })
  const payload = (await response.json().catch(() => null)) as {
    code?: number
    data?: { mid?: number; uname?: string; isLogin?: boolean }
  } | null
  if (!payload) throw new BiliError('登录状态返回了无法解析的响应')
  // `-101` and `isLogin: false` both mean the session is gone, which is a
  // settled answer rather than an error: the reader fixes it by signing in,
  // not by retrying.
  if (payload.code !== 0 || payload.data?.isLogin !== true) return null
  const mid = Number(payload.data?.mid ?? 0)
  const uname = String(payload.data?.uname ?? '').trim()
  // An accepted session always carries an account id; one that somehow does
  // not cannot be asked about, so it reads the same as no session here.
  if (!(mid > 0)) return null
  return { mid, uname }
}

/**
 * Ask the live side which room the account anchors.
 *
 * @param cookie - the Cookie header carrying the session.
 * @param mid - the account id `nav` reported.
 * @param timeoutMs - request budget.
 * @returns the real room id, or null when the account has no live room.
 * @throws {BiliError} when the endpoint refuses or cannot be read.
 */
async function masterRoomId(cookie: string, mid: number, timeoutMs: number): Promise<number | null> {
  const response = await fetch(`${MASTER_URL}?uid=${mid}`, {
    headers: { 'User-Agent': UA, Referer: 'https://live.bilibili.com/', Cookie: cookie },
    signal: AbortSignal.timeout(timeoutMs),
  })
  const payload = (await response.json().catch(() => null)) as {
    code?: number
    data?: { room_id?: number }
  } | null
  if (!payload) throw new BiliError('主播信息返回了无法解析的响应')
  if (payload.code !== 0) throw new BiliError(`读取主播信息失败（${payload.code}）`, payload.code)
  // A room id of 0 means the account exists but has no live room, which is a
  // settled answer for as long as this session is in force. A refusal is
  // not: it is cached as an error and retried, because it says something
  // about this request rather than about the account.
  const roomId = Number(payload.data?.room_id ?? 0)
  return roomId > 0 ? roomId : null
}

/**
 * Detect the live room that belongs to the account behind the stored login.
 *
 * Never throws: every way this can end, including a missing credential, is
 * one of the states the page words its row from. A network failure returns
 * `error` and the page keeps whatever it already knew, because one failed
 * probe is not evidence that the room stopped existing.
 *
 * @param timeoutMs - budget for each of the two calls.
 * @param preferCustomCredential - which credential store wins when both hold one.
 * @returns the detection result.
 */
export async function resolveOwnRoom(
  timeoutMs: number,
  preferCustomCredential = true,
): Promise<OwnRoomResult> {
  let cookie: string
  try {
    cookie = buildCookie(preferCustomCredential)
  } catch {
    // No session exists, so the empty key holds this answer until a
    // credential appears, which changes the key on its own.
    return remember('', { state: 'signed-out' })
  }

  const session = cookieValue(cookie, 'SESSDATA')
  const hit = cache.get(session)
  if (hit !== undefined && (hit.expiresAt === 0 || hit.expiresAt > Date.now())) {
    return hit.result
  }

  let account: { mid: number; uname: string } | null
  try {
    account = await accountMid(cookie, timeoutMs)
  } catch (error) {
    return remember(session, detectionFailure(error))
  }
  if (account === null) return remember(session, { state: 'signed-out' })

  let roomId: number | null
  try {
    roomId = await masterRoomId(cookie, account.mid, timeoutMs)
  } catch (error) {
    return remember(session, detectionFailure(error))
  }
  if (roomId === null) return remember(session, { state: 'no-room' })
  return remember(session, { state: 'ok', roomId, uname: account.uname })
}

/**
 * Word one detection failure without leaking a stack or a raw TypeError.
 *
 * @param error - whatever the failed call threw.
 * @returns the `error` state with a readable message.
 */
function detectionFailure(error: unknown): Extract<OwnRoomResult, { state: 'error' }> {
  const message =
    error instanceof BiliError && error.message !== '' ? error.message : '识别自己的直播间失败'
  return { state: 'error', message }
}
