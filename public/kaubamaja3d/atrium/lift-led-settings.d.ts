export type LiftLedSettings = { version: 1; revision: number; mode: 'visual' | 'brand' | 'off'; brandName: string; message: string; website: string; primary: string; accent: string; logoUrl: string }
export const DEFAULT_LIFT_LED: Readonly<LiftLedSettings>
export function parseLiftLedSettings(value: unknown): LiftLedSettings
