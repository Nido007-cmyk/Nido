// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// Stub de expo-system-ui para Jest: su build es ESM y Jest no lo transforma.
module.exports = {
  setBackgroundColorAsync: jest.fn(async () => {}),
  getBackgroundColorAsync: jest.fn(async () => null),
};
