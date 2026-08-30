const { getDefaultConfig } = require('expo/metro-config')
const { withNativeWind } = require('nativewind/metro')
const path = require('path')

const projectRoot = __dirname
const workspaceRoot = path.resolve(projectRoot, '../..')

const config = getDefaultConfig(projectRoot)

config.watchFolders = [workspaceRoot]
config.resolver.blockList = [
  // Rust build artifacts from the desktop Tauri app — Metro crashes trying
  // to watch ephemeral temp files that disappear mid-scan.
  new RegExp(`${workspaceRoot.replace(/\\/g, '\\\\')}[/\\\\]apps[/\\\\]desktop[/\\\\]src-tauri[/\\\\]target[/\\\\].*`),
]
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
]

const withNativeWindConfig = withNativeWind(config, { input: './global.css' })

// Hard-override React resolution so every package in the pnpm store
// uses the single React instance from the app's node_modules.
// extraNodeModules is only a fallback and cannot fix pnpm store conflicts.
const upstreamResolveRequest = withNativeWindConfig.resolver.resolveRequest
withNativeWindConfig.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react' || moduleName.startsWith('react/')) {
    return {
      filePath: require.resolve(moduleName, { paths: [projectRoot] }),
      type: 'sourceFile',
    }
  }
  if (upstreamResolveRequest) {
    return upstreamResolveRequest(context, moduleName, platform)
  }
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = withNativeWindConfig
