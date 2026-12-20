import {readFile} from 'node:fs/promises';

const assets = new Map([
  ['/tegelased', ['index.html', 'text/html']],
  ['/tegelased/', ['index.html', 'text/html']],
  ['/tegelased/app.js', ['app.js', 'text/javascript']],
  ['/tegelased/characters.js', ['characters.js', 'text/javascript']],
  ['/tegelased/style.css', ['style.css', 'text/css']],
]);

// This route is registered only by the local Vite server, outside the app build.
export async function serveCharacterViewer(req, res, pathname) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, {Allow: 'GET, HEAD'});
    res.end();
    return;
  }
  const asset = assets.get(pathname);
  if (!asset) {
    res.writeHead(404);
    res.end();
    return;
  }
  const content = await readFile(new URL(asset[0], import.meta.url));
  res.writeHead(200, {'Content-Type': `${asset[1]}; charset=utf-8`});
  res.end(req.method === 'HEAD' ? undefined : content);
}
