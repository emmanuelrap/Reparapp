const fs = require('node:fs');
const loopback = value => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(value);
function devLoginMiddleware(file) {
  return (req, res, next) => {
    if (req.url !== '/__dev/login-defaults') return next();
    const host = req.headers.host || '';
    const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/.test(host);
    const origin = req.headers.origin;
    if (req.method !== 'GET' || !localHost || !loopback(req.socket.remoteAddress) ||
      req.headers['sec-fetch-site'] === 'cross-site' || (origin && origin !== `http://${host}`)) {
      res.statusCode = 403; res.end(); return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const value = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (value.identifier !== 'propietario.prueba@example.com' || typeof value.password !== 'string' || !value.password) throw Error();
      res.end(JSON.stringify({ identifier: value.identifier, password: value.password }));
    } catch { res.statusCode = 404; res.end('{}'); }
  };
}
module.exports = { devLoginMiddleware };
