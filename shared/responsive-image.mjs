export function responsiveImageProps(image, assets, preferred = 'large') {
  const asset = assets?.[image]
  if (!asset?.variants) return { src: image }
  const variants = Object.values(asset.variants)
    .filter(item => item && typeof item.url === 'string' && Number.isFinite(item.width) && item.width > 0)
    .filter((item, index, all) => all.findIndex(other => other.url === item.url) === index)
    .sort((a, b) => a.width - b.width)
  if (!variants.length) return { src: image }
  return { src: asset.variants[preferred]?.url || image, srcSet: variants.map(item => `${item.url} ${item.width}w`).join(', ') }
}
