import type {IncomingMessage, ServerResponse} from 'node:http'

export function serveCharacterViewer(req: IncomingMessage, res: ServerResponse, pathname: string): Promise<void>
