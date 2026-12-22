const base='/kaubamaja3d/atrium/media/opening-v2-';
export const mallOpeningMedia={mobile:{poster:base+'mobile.webp',video:base+'mobile.mp4',width:780,height:850},desktop:{poster:base+'desktop.webp',video:base+'desktop.mp4',width:1680,height:672}};

// Parse the whole picture together. Setting a detached img.src first makes
// WebKit download the desktop fallback before it discovers the mobile source.
export function mallOpeningMarkup(){
  const m=mallOpeningMedia.mobile,d=mallOpeningMedia.desktop;
  return `<div class="directory-mall__opening" data-opening-mobile="${m.video}" data-opening-desktop="${d.video}" data-mobile-aspect="${m.width/m.height}" data-desktop-aspect="${d.width/d.height}"><div class="directory-mall__opening-motion"><picture><source media="(max-width: 640px)" srcset="${m.poster}"><img src="${d.poster}" alt="" decoding="async" fetchpriority="high"></picture><video muted playsinline loop preload="none" aria-hidden="true" disablepictureinpicture></video></div></div>`;
}

export function mallOpeningHead(){
  // Insert after the viewport meta and before app modules. The tiny classic
  // entry observes the incoming body without waiting for WebKit's module queue.
  return `<link rel="preload" as="image" href="${mallOpeningMedia.mobile.poster}" media="(max-width: 640px)" fetchpriority="high"><link rel="preload" as="image" href="${mallOpeningMedia.desktop.poster}" media="(min-width: 641px)" fetchpriority="high"><link rel="stylesheet" href="/kaubamaja3d/atrium/opening.css"><script src="/kaubamaja3d/atrium/opening-boot.js"></script>`;
}
