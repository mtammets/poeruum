/* global document, Path2D */
// Animate the existing roof artwork, preserving its actual pixels and layout.
export function createReelLogo({ artwork, bounds, brand, paths, width, height }) {
  const pixels = artwork.getContext('2d').getImageData(0, 0, artwork.width, artwork.height)
  const unit = artwork.height / bounds.w
  const splitX = Math.round((-8.5 - bounds.x) * unit)
  const splitY = Math.round((2.5 - bounds.y) * unit)
  function inkBounds(x0, y0, x1, y1) {
    let left = x1, top = y1, right = -1, bottom = -1
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (pixels.data[(y * artwork.width + x) * 4 + 3] < 2) continue
      left = Math.min(left, x); right = Math.max(right, x)
      top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
    if (right < left || bottom < top) throw Error('The original roof logo artwork is incomplete')
    return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
  }
  const full = inkBounds(0, 0, artwork.width, artwork.height)
  const icon = inkBounds(0, 0, splitX, splitY)
  const word = inkBounds(splitX, 0, artwork.width, splitY)
  const descriptor = inkBounds(0, splitY, artwork.width, artwork.height)
  const scale = width * .79 / full.width
  const x = (width - full.width * scale) / 2 - full.x * scale
  const y = height * .215 - full.height * scale / 2 - full.y * scale
  const strokes = paths.map(d => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', d)
    return { path: new Path2D(d), length: path.getTotalLength() }
  })
  const totalLength = strokes.reduce((sum, stroke) => sum + stroke.length, 0)
  const clamp = value => Math.max(0, Math.min(1, value))
  const ease = value => { const t = clamp(value); return 1 - (1 - t) ** 3 }
  function layer(ctx, box, progress, lift = 0) {
    if (progress <= 0) return
    const p = ease(progress)
    ctx.save(); ctx.globalAlpha = p
    ctx.beginPath(); ctx.rect(box.x - 1, box.y - 1, box.width + 2, box.height + 2); ctx.clip()
    ctx.drawImage(artwork, 0, lift * (1 - p) / scale)
    ctx.restore()
  }
  return {
    metadata: { source: 'Original Exterior roof LED artwork texture', background: 'Moving mall footage', transparent: true,
      layout: full, animatedUntil: 1.35, completeLogoHold: 2.25 },
    draw(ctx, seconds) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.setTransform(scale, 0, 0, scale, x, y)
      if (seconds >= 1.35) { ctx.drawImage(artwork, 0, 0); ctx.restore(); return }
      if (seconds >= .9) layer(ctx, icon, 1)
      else {
        ctx.save()
        ctx.translate((-11.95 - bounds.x) * unit, (-1.5 - bounds.y) * unit)
        ctx.scale(unit * .08, unit * .08)
        const enter = ease(seconds / .28), size = .96 + .04 * enter
        ctx.translate(20, 20); ctx.scale(size, size); ctx.translate(-20, -20)
        ctx.globalAlpha = enter; ctx.fillStyle = brand.green
        ctx.beginPath(); ctx.roundRect(1, 1, 38, 38, 11); ctx.fill()
        ctx.strokeStyle = brand.yellow; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
        let remaining = totalLength * ease((seconds - .05) / .75)
        for (const stroke of strokes) {
          if (remaining > 0) {
            ctx.setLineDash(remaining >= stroke.length ? [] : [remaining, stroke.length + 1])
            ctx.stroke(stroke.path)
          }
          remaining -= stroke.length
        }
        ctx.restore()
      }
      layer(ctx, word, (seconds - .2) / .75, 20)
      layer(ctx, descriptor, (seconds - .65) / .65, 12)
      ctx.restore()
    },
  }
}
