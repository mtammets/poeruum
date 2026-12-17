import type { StoreDirectoryEntry } from '../../shared/store-directory.mjs'
import { requireSupabase } from './supabase'

export type DirectoryView = 'standard' | '3d'
export type DirectoryPresentation = { view: DirectoryView; revision: number }

export function directoryPreviewView(search: string, allowed: boolean): DirectoryView | null {
  if (!allowed) return null
  const view = new URLSearchParams(search).get('mall')
  return view === 'standard' || view === '3d' ? view : null
}

export function parseDirectoryPresentation(value: unknown): DirectoryPresentation {
  const data = value as Partial<DirectoryPresentation> | null
  if (!data || !['standard', '3d'].includes(data.view ?? '') || !Number.isSafeInteger(data.revision) || data.revision! < 0) {
    throw new Error('Kaubamaja vaate seadistust ei õnnestunud laadida.')
  }
  return data as DirectoryPresentation
}

export async function loadDirectoryPresentation(signal?: AbortSignal): Promise<DirectoryPresentation> {
  const query = requireSupabase().rpc('get_directory_presentation')
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error) throw new Error('Kaubamaja vaate seadistust ei õnnestunud laadida. Kontrolli, et veebivaate andmebaasiuuendus on paigaldatud.')
  return parseDirectoryPresentation(data)
}

export class DirectoryPresentationConflict extends Error {
  constructor() { super('Vaate seadistus on vahepeal muutunud. Laadi salvestatud seadistus ja proovi uuesti.') }
}

export async function saveDirectoryPresentation(settings: DirectoryPresentation): Promise<DirectoryPresentation> {
  const { data, error } = await requireSupabase().rpc('admin_set_directory_presentation', {
    next_view: settings.view, expected_revision: settings.revision,
  })
  if (error?.code === '40001') throw new DirectoryPresentationConflict()
  if (error) throw new Error(error.code === '42501' ? 'Vaate muutmiseks on vaja administraatori õigusi.' : 'Kaubamaja vaadet ei õnnestunud salvestada.')
  return parseDirectoryPresentation(data)
}

// Explicitly map the already-public catalogue. Never forward a Pi scene or
// arbitrary backend objects to the embedded renderer.
export function publicMallCatalog(stores: StoreDirectoryEntry[]) {
  const image = (value: string | null) => {
    if (!value) return null
    try { return new URL(value).protocol === 'https:' ? value : null } catch { return value.startsWith('/') && !value.startsWith('//') ? value : null }
  }
  return stores.slice(0, 100).map(store => ({
    id: store.id, slug: store.slug, name: store.name.slice(0, 80), status: 'open' as const,
    logo: image(store.logoUrl), product_count: Math.min(store.products.length, 80),
    products: store.products.slice(0, 80).map(product => ({ id: product.id, name: product.name.slice(0, 120), image: image(product.imageUrl), price: product.price, salePrice: product.salePrice })),
  }))
}
