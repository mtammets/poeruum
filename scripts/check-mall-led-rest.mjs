// A complete show and rest, including the independent exterior and lift.
process.env.SHOW_PROFILE ||= process.argv[2] || 'desktop';
process.env.SHOW_OUTPUT ||= `output/led-rest/${process.env.SHOW_PROFILE}`;
process.env.SHOW_FULL_CYCLE = '1';
await import('./check-interior-show.mjs');
