import type { IncomingMessage, ServerResponse } from 'node:http'
export type MallActivity = { version: 1; state: 'live' | 'unavailable'; observedAt: string | null; hall: number; stores: { id: string; count: number }[] }
export type MallLiveService = { get(): Promise<MallActivity>; readonly diagnostics: { reads: number; refreshAt: number; failures: number } }
export function aggregateMallActivity(scene: unknown, now?: number): MallActivity
export function createMallLiveService(options: { readScene(): Promise<unknown>; now?: () => number; ttl?: number }): MallLiveService
export function configuredMallLiveService(env: Record<string, string | undefined>): MallLiveService
export function serveMallLive(req: IncomingMessage, res: ServerResponse, service: MallLiveService): Promise<void>
