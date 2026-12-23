/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { requireNativeModule } from "expo-modules-core";

interface BundledAssetsNativeModule {
  list(subdir: string): Promise<string[]>;
  copyToFile(assetPath: string, destination: string): Promise<number>;
}

const BundledAssets = requireNativeModule<BundledAssetsNativeModule>("BundledAssets");

/** Lists files under android/app/src/main/assets/<subdir>/ inside the APK. */
export function listBundledAssets(subdir: string): Promise<string[]> {
  return BundledAssets.list(subdir);
}

/**
 * Copies android/app/src/main/assets/<assetPath> to `destination`, purely
 * locally, no network. `destination` is a file:// URI under
 * FileSystem.documentDirectory, or a plain path: the native side takes both.
 * Returns the copied file's size in bytes.
 */
export function copyBundledAssetToFile(assetPath: string, destination: string): Promise<number> {
  return BundledAssets.copyToFile(assetPath, destination);
}
