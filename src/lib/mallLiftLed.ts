import { DEFAULT_LIFT_LED, parseLiftLedSettings, type LiftLedSettings } from '../../public/kaubamaja3d/atrium/lift-led-settings.js'
import { requireSupabase } from './supabase'
export { DEFAULT_LIFT_LED, type LiftLedSettings }

export async function loadLiftLed(signal?: AbortSignal): Promise<LiftLedSettings> {
  const query = requireSupabase().rpc('get_mall_lift_led')
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error) throw new Error('Lifti LED-i seadistust ei õnnestunud laadida.')
  return parseLiftLedSettings(data)
}
export class LiftLedConflict extends Error {
  constructor() { super('Lifti seadistus on vahepeal muutunud. Laadi salvestatud seadistus ja proovi uuesti.') }
}
export async function saveLiftLed(settings: LiftLedSettings): Promise<LiftLedSettings> {
  const valid = parseLiftLedSettings(settings)
  const { data, error } = await requireSupabase().rpc('admin_set_mall_lift_led', { settings: valid, expected_revision: valid.revision })
  if (error?.code === '40001') throw new LiftLedConflict()
  if (error) throw new Error(error.code === '42501' ? 'Lifti muutmiseks on vaja administraatori õigusi.' : 'Lifti seadistust ei õnnestunud salvestada.')
  return parseLiftLedSettings(data)
}
export async function uploadLiftLogo(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Vali PNG-, WebP- või JPG-logo, kuni 5 MB.')
  }
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Logo töötlemine ebaõnnestus.')), 'image/webp', .92))
    if (blob.size > 1048576) throw new Error('Logo on liiga suur. Vali väiksem pilt.')
    const bucket = requireSupabase().storage.from('mall-lift-branding'), name = `${crypto.randomUUID()}.webp`
    const { error } = await bucket.upload(name, blob, { contentType: 'image/webp', cacheControl: '31536000', upsert: false })
    if (error) throw new Error('Logo üleslaadimine ebaõnnestus.')
    return bucket.getPublicUrl(name).data.publicUrl
  } finally { bitmap.close() }
}
