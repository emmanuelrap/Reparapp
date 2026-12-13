const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Share the canonical fictional fixture without copying its data.
config.watchFolders = [path.resolve(__dirname, '../../fixtures')];
// Use the vendor's self-contained UMD build. Its ESM -> tslib Node export chain
// is incompatible with Metro's interop and crashes before the app can render.
const upstreamResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'pdf-lib') return { type: 'sourceFile', filePath: require.resolve('pdf-lib/dist/pdf-lib.min.js') };
  return upstreamResolve ? upstreamResolve(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};
// Development-server only: credentials are read from an ignored local file, not bundled.
const { devLoginMiddleware } = require('./scripts/dev-login-middleware.cjs');
config.server = { ...config.server, enhanceMiddleware: middleware => {
  const localLogin = devLoginMiddleware(path.resolve(__dirname, '.dev-login.json'));
  return (req, res, next) => localLogin(req, res, () => middleware(req, res, next));
} };
module.exports = config;
