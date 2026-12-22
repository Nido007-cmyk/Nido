// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// Stub de download-wake-lock para Jest: con el stub universal de
// expo-modules-core parecería que este build trae la parte nativa.
module.exports = {
  acquireDownloadWakeLock: jest.fn(() => false),
  releaseDownloadWakeLock: jest.fn(() => {}),
  startAnsweringKeepAlive: jest.fn(() => false),
  stopAnsweringKeepAlive: jest.fn(() => {}),
  startDownloadKeepAlive: jest.fn(() => false),
  stopDownloadKeepAlive: jest.fn(() => {}),
  canHashNatively: () => false,
  sha256FileNative: jest.fn(async () => {
    throw new Error("sin parte nativa en Jest");
  }),
};
