import type { IncomingMessage, ServerResponse } from 'node:http'
export function configuredMusicAdmin(env: Record<string, string | undefined>, options?: { development?: boolean }): {
  handle(req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean>
  close(): Promise<void>
}
