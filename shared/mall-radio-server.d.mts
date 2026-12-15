import type { IncomingMessage, ServerResponse } from 'node:http'
export type MallRadioMedia = { id: string; kind: 'music' | 'announcement' | 'jingle'; intro?: { id: string; duration: number } }
export type MallRadioState = { version: 1; state: 'live' | 'paused' | 'buffering' | 'unavailable'; observedAt: string | null; serverNow: string;
  trackId: string | null; playbackId: string | null; position: number; duration: number; volume: number;
  media?: MallRadioMedia; next?: MallRadioMedia | null;
  crossfade?: { fromPlaybackId: string; duration: number; start: number } | null;
  overlay?: { media: MallRadioMedia; playbackId: string; position: number; duration: number; duckMusic: boolean } | null }
type AudioRequest = { method: string; headers: Record<string, string>; signal: AbortSignal }
export type MallRadioService = { get(): Promise<MallRadioState>; audio(id: string, request: AudioRequest): Promise<Response>; close(): Promise<void> }
export function publicRadioState(value: unknown, now?: number): MallRadioState
export function createMallRadioService(options: { read(): Promise<unknown>; stream(id: string, request: AudioRequest): Promise<Response>; now?: () => number }): MallRadioService
export function configuredMallRadioService(env: Record<string, string | undefined>): MallRadioService
export function serveMallRadio(req: IncomingMessage, res: ServerResponse, service: MallRadioService): Promise<void>
