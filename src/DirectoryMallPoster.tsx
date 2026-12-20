export default function DirectoryMallPoster() {
  return <picture className="directory-mall__poster" aria-hidden="true">
    <source media="(max-width: 640px)" srcSet="/kaubamaja3d/atrium/media/opening-mobile.webp" />
    <img src="/kaubamaja3d/atrium/media/opening-desktop.webp" alt="" decoding="async" fetchPriority="high" />
  </picture>
}
