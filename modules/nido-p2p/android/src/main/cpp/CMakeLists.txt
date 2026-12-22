# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
#
# ML-KEM-768 (mlkem-native v2.0.0) y ML-DSA-65 (mldsa-native v2.1.0) nativos,
# vendorizados en mlkem-native/ y mldsa-native/.
# En arm64-v8a se compila también el ensamblador AArch64 verificado.
cmake_minimum_required(VERSION 3.18)
project(nidopqc C ASM)

set(NIDO_MLKEM_SOURCES nido_mlkem.c nido_mlkem_jni.c)
set(NIDO_MLDSA_SOURCES nido_mldsa.c nido_mldsa_jni.c)
if(ANDROID_ABI STREQUAL "arm64-v8a")
  list(APPEND NIDO_MLKEM_SOURCES mlkem-native/mlkem_native_asm.S)
  list(APPEND NIDO_MLDSA_SOURCES mldsa-native/mldsa_native_asm.S)
else()
  add_compile_definitions(NIDO_MLKEM_PORTABLE NIDO_MLDSA_PORTABLE)
endif()

add_library(nidomlkem SHARED ${NIDO_MLKEM_SOURCES})
target_compile_definitions(nidomlkem PRIVATE MLK_CONFIG_FILE="nido_mlkem_config.h")
add_library(nidomldsa SHARED ${NIDO_MLDSA_SOURCES})
target_compile_definitions(nidomldsa PRIVATE MLD_CONFIG_FILE="nido_mldsa_config.h")

# El filtro del registro del sistema (nido_log_jni.c).
add_library(nidolog SHARED nido_log_jni.c)
target_link_libraries(nidolog log dl)

foreach(lib nidomlkem nidomldsa nidolog)
  target_include_directories(${lib} PRIVATE ${CMAKE_CURRENT_SOURCE_DIR})
  target_compile_options(${lib} PRIVATE -O2 -std=c99 -Wall -Wextra -fvisibility=hidden)
  # Páginas de 16 KB (Android 15+).
  target_link_options(${lib} PRIVATE "-Wl,-z,max-page-size=16384")
endforeach()
