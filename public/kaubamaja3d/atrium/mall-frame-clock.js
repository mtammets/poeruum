// Keep the 30 fps phase through small requestAnimationFrame timestamp jitter.
// Scheduling every deadline from the last callback accumulates that jitter and
// periodically skips a whole display refresh, especially in WebKit.
export function nextFrameDeadline(now,deadline,interval=1000/30){
  if(now<deadline-3)return null;
  // A genuinely late callback starts a fresh interval. Never repay a long
  // stall with a burst of catch-up renders into an already busy GPU queue.
  return now-deadline>interval*.35?now+interval:deadline+interval;
}
