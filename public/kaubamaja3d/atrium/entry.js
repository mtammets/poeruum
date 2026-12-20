if (parent !== window) document.documentElement.classList.add('embedded');
import('./mall.js').catch(() => {
  if (parent !== window) parent.postMessage({type:'mall:error'}, location.origin);
});
