import type { IncomingMessage, ServerResponse } from 'node:http'

export function createMusicAdmin(directory: string): Promise<{
  handle(req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean>
  available: boolean
  stop(): void
}>
