const path = require("path")
const fs = require("fs")
const { getDefaultConfig: getDefaultExpoConfig } = require("expo/metro-config")

metroConfig = (() => {
  const config = getDefaultExpoConfig(__dirname)

  const { transformer, resolver } = config

  config.transformer = {
    ...transformer,
    babelTransformerPath: require.resolve("react-native-svg-transformer"),
  }
  config.resolver = {
    ...resolver,
    assetExts: resolver.assetExts.filter((ext) => ext !== "svg"),
    sourceExts: [...resolver.sourceExts, "svg"],
    // Web : tslib (dépendance de pdf-lib, en version 1.x imbriquée) est résolu via sa condition
    // « import » vers modules/index.js, qui fait `import tslib from '../tslib.js'` sur un fichier UMD :
    // dans le bundle web, ce défaut vaut undefined → « Cannot destructure property '__extends' »,
    // et l'application entière reste sur un écran blanc. On sert à la place tslib.es6.js (exports
    // nommés ES), du même paquet : même version, même code.
    resolveRequest: (context, moduleName, platform) => {
      const resolved = (resolver.resolveRequest ?? context.resolveRequest)(context, moduleName, platform)
      if (platform === "web" && moduleName === "tslib" && resolved?.type === "sourceFile") {
        let dir = path.dirname(resolved.filePath)
        if (path.basename(dir) === "modules") dir = path.dirname(dir)
        const es6 = path.join(dir, "tslib.es6.js")
        if (fs.existsSync(es6)) return { type: "sourceFile", filePath: es6 }
      }
      return resolved
    },
  }

  return config
})()

module.exports = metroConfig;