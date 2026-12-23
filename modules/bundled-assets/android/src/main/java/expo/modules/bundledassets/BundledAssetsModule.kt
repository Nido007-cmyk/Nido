/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.bundledassets

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Copies large model files that were baked into the APK's compiled assets
 * (android/app/src/main/assets/models/, populated at build time by the
 * retired plugins/withBundledModels.js — removed in 0.1.99 because it
 * copied the weights without verifying them; today only the corpus packs
 * are baked in, by plugins/withBundledPacks.js) out to the app's regular document
 * directory, so the rest of the app can treat bundled and downloaded models
 * identically via plain file paths. This copy is purely local — reading
 * from the APK's own assets, writing to internal storage — and never
 * touches the network, which is what lets the app work fully offline
 * immediately after install.
 */
class BundledAssetsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BundledAssets")

    // Lists files under the APK's assets/<subdir>/ (e.g. "models"), or an
    // empty list if the directory doesn't exist (no bundled models built in).
    AsyncFunction("list") { subdir: String ->
      val assetManager = appContext.reactContext?.assets
        ?: return@AsyncFunction emptyArray<String>()
      try {
        assetManager.list(subdir) ?: emptyArray<String>()
      } catch (e: Exception) {
        emptyArray<String>()
      }
    }

    // Streams android/app/src/main/assets/<assetPath> to the destination (a
    // file:// URI, as Expo hands it out, or a plain path), overwriting any
    // existing file. Runs off the main thread (AsyncFunction default) since
    // this copies up to a few GB.
    AsyncFunction("copyToFile") { assetPath: String, destination: String ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("BundledAssets: no react context")
      context.assets.open(assetPath).use { input ->
        BundledAssetsCore.copy(input, BundledAssetsCore.fileOf(destination))
      }
    }
  }
}
