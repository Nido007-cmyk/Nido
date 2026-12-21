// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// Stub de expo-keep-awake para Jest: su build es ESM y Jest no lo transforma.
module.exports = {
  activateKeepAwake: jest.fn(),
  deactivateKeepAwake: jest.fn(),
};
