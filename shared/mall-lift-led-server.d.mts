import type { IncomingMessage, ServerResponse } from 'node:http'
import type { LiftLedSettings } from '../public/kaubamaja3d/atrium/lift-led-settings.js'
export type LiftLedService = { get(): Promise<LiftLedSettings> }
export function createLiftLedService(options: { read(): Promise<unknown>; now?: () => number; ttl?: number }): LiftLedService
export function configuredLiftLedService(env: Record<string, string | undefined>): LiftLedService
export function serveLiftLed(req: IncomingMessage, res: ServerResponse, service: LiftLedService): Promise<void>
