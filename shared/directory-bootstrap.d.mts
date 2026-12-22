import type { DirectoryCampaign } from '../src/lib/directoryCampaign'
import type { DirectoryPresentation } from '../src/lib/directoryPresentation'
export type DirectoryBootstrap = { version: 1; campaign: DirectoryCampaign; presentation: DirectoryPresentation }
export function parseDirectoryBootstrap(value: unknown): DirectoryBootstrap | null
export function directoryBootstrapShowsMall(value: DirectoryBootstrap | null): boolean
export function createDirectoryBootstrapLoader(options: { url: string; key: string; fetcher?: typeof fetch; now?: () => number }): () => Promise<DirectoryBootstrap | null>
