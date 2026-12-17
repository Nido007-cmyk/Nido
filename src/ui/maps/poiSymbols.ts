/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Los símbolos de la leyenda del mapa: los mismos dibujos que el
 * constructor pone en las teselas (scripts/build-poi-legend.py los dibuja
 * con su código y check-map-pack-builder.py exige que estén al día).
 * Archivo generado a mano a partir de assets/maps/legend/: una entrada por
 * PNG.
 */
import type { ImageSourcePropType } from "react-native";

export const POI_SYMBOLS: Readonly<Record<string, ImageSourcePropType>> = {
  assembly_point: require("../../../assets/maps/legend/poi-assembly_point.png"),
  clinic: require("../../../assets/maps/legend/poi-clinic.png"),
  defibrillator: require("../../../assets/maps/legend/poi-defibrillator.png"),
  drinking_water: require("../../../assets/maps/legend/poi-drinking_water.png"),
  fire_station: require("../../../assets/maps/legend/poi-fire_station.png"),
  fuel: require("../../../assets/maps/legend/poi-fuel.png"),
  hospital: require("../../../assets/maps/legend/poi-hospital.png"),
  pharmacy: require("../../../assets/maps/legend/poi-pharmacy.png"),
  police: require("../../../assets/maps/legend/poi-police.png"),
  shelter: require("../../../assets/maps/legend/poi-shelter.png"),
  supermarket: require("../../../assets/maps/legend/poi-supermarket.png"),
  toilets: require("../../../assets/maps/legend/poi-toilets.png"),
};

export const POI_SYMBOLS_V2: Readonly<Record<string, ImageSourcePropType>> = {
  clinic: require("../../../assets/maps/legend/poi-v2-clinic.png"),
  defibrillator: require("../../../assets/maps/legend/poi-v2-defibrillator.png"),
  drinking_water: require("../../../assets/maps/legend/poi-v2-drinking_water.png"),
  fire_station: require("../../../assets/maps/legend/poi-v2-fire_station.png"),
  hospital: require("../../../assets/maps/legend/poi-v2-hospital.png"),
  pharmacy: require("../../../assets/maps/legend/poi-v2-pharmacy.png"),
  police: require("../../../assets/maps/legend/poi-v2-police.png"),
};
