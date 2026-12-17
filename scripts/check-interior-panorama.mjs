// Keep the established command pointed at the current, shader-driven show.
process.env.SHOW_PROFILE ||= process.env.PANORAMA_PROFILE || 'desktop';
process.env.SHOW_OUTPUT ||= process.env.PANORAMA_OUTPUT || `output/interior-panorama/${process.env.SHOW_PROFILE}`;
await import('./check-interior-show.mjs');
