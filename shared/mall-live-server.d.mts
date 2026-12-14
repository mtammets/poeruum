import type { IncomingMessage, ServerResponse } from 'node:http'
export type MallActivity = { version: 1; state: 'live' | 'unavailable'; observedAt: string | null; hall: number; stores: { id: string; count: number }[] }
export type MallBuilding = { version: 1; rooms: { id: string; storeId: string | null; role: string | null; slot: number; x: number; z: number; angle: number; width: number; depth: number; wing: string }[] }
export type MallLiveService = { get(): Promise<MallActivity>; getBuilding(): Promise<MallBuilding>; readonly diagnostics: { reads: number; refreshAt: number; failures: number } }
export function createMallBuildingProjector(): (stores: unknown) => MallBuilding | null
export function aggregateMallActivity(scene: unknown, now?: number): MallActivity
export function createMallLiveService(options: { readScene(): Promise<unknown>; now?: () => number; ttl?: number }): MallLiveService
export function configuredMallLiveService(env: Record<string, string | undefined>): MallLiveService
export function serveMallLive(req: IncomingMessage, res: ServerResponse, service: MallLiveService): Promise<void>
export function serveMallBuilding(req: IncomingMessage, res: ServerResponse, service: MallLiveService): Promise<void>
