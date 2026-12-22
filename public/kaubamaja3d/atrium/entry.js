if (parent !== window) document.documentElement.classList.add('embedded');
const failed = () => {
  if (parent !== window) parent.postMessage({type:'mall:error'}, location.origin);
};
window.addEventListener('error', event => { if (event instanceof ErrorEvent) failed(); });
window.addEventListener('unhandledrejection', failed);
import('./mall.js').catch(failed);
