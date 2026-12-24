// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// Stub de nido-geo (GPS y brújula del teléfono) para Jest: el módulo pide
// su parte nativa al usarse y el stub universal de expo-modules-core la
// haría parecer presente. Aquí el aparato no tiene GPS ni brújula.
const sub = { remove: () => {} };
module.exports = {
  isAvailable: () => false,
  hasGps: () => false,
  isGpsEnabled: () => false,
  // B-19: los valores de verdad del módulo («precise» | «approximate» |
  // «none»); «denied» no existe y escondía ramas que nunca se probaban.
  locationPermission: () => "none",
  hasCompass: () => false,
  declination: () => NaN,
  startLocation: jest.fn(() => "unavailable"),
  stopLocation: jest.fn(() => {}),
  startHeading: jest.fn(() => "unavailable"),
  stopHeading: jest.fn(() => {}),
  openLocationSettings: jest.fn(() => false),
  addLocationListener: jest.fn(() => sub),
  addGpsStatusListener: jest.fn(() => sub),
  addHeadingListener: jest.fn(() => sub),
  hasStreets: () => false,
  attachStreets: jest.fn(() => "1"),
  openStreets: jest.fn(async () => 0),
  streetRoute: jest.fn(async () => ({ status: "no-route", legs: [], points: [], names: [] })),
  searchStreetNames: jest.fn(async () => []),
  mapTile: jest.fn(async () => null),
  closeStreets: jest.fn(async () => {}),
};
