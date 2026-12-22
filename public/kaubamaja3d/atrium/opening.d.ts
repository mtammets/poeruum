export type MallOpening = {
  readonly paused: boolean
  adopt(): void
  snapshot(): { age: number; posterAspect: number; sentAt: number }
  setPlaying(value: boolean, userInitiated?: boolean): void
  release(): void
  dispose(): void
}
export function getMallOpening(element: HTMLElement): MallOpening
