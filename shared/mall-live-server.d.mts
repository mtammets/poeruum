import type { IncomingMessage, ServerResponse } from 'node:http'
export type MallVisit = { id: string; store_id: string | null; product_id: string | null; reading_active: boolean; entered_at: string; activity_at: string; seen_at: string; device_type: 'mobile' | 'tablet' | 'desktop' | null }
export type MallActivity = { version: 1; state: 'live' | 'unavailable'; observedAt: string | null; hall: number; stores: { id: string; count: number }[]; visitors?: MallVisit[] }
export type MallBuilding = { version: 1; rooms: { id: string; storeId: string | null; role: string | null; slot: number; x: number; z: number; angle: number; width: number; depth: number; wing: string }[] }
export type MallLiveService = { get(): Promise<MallActivity>; getBuilding(): Promise<MallBuilding>; readonly diagnostics: { reads: number; refreshAt: number; failures: number } }
export function createMallBuildingProjector(): (stores: unknown) => MallBuilding | null
export function aggregateMallActivity(scene: unknown, now?: number): MallActivity
export function createLocalMallVisitProjector(): (scene: unknown, now?: number) => MallActivity
export function createMallVisitProjector(options?: { local?: boolean }): (scene: unknown, now?: number) => MallActivity
export function createMallLiveService(options: { readScene(): Promise<unknown>; now?: () => number; ttl?: number; localVisits?: boolean; visits?: boolean }): MallLiveService
export function configuredMallLiveService(env: Record<string, string | undefined>, options?: { localVisits?: boolean }): MallLiveService
export function createPublicMallLiveService(options?: { fetchSnapshot?: typeof fetch; now?: () => number }): Pick<MallLiveService, 'get' | 'getBuilding'>
export function serveMallLive(req: IncomingMessage, res: ServerResponse, service: Pick<MallLiveService, 'get'>): Promise<void>
export function serveMallBuilding(req: IncomingMessage, res: ServerResponse, service: Pick<MallLiveService, 'getBuilding'>): Promise<void>
