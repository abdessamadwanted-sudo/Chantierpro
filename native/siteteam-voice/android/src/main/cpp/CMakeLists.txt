cmake_minimum_required(VERSION 3.18)
project(siteteamwhisper C CXX)

# whisper.cpp v1.7.2 (MIT), commit épinglé : récupéré à la compilation, jamais copié dans le dépôt.
# Pour compiler hors Android (test hôte) : -DFETCHCONTENT_SOURCE_DIR_WHISPER=/chemin/whisper.cpp -DSTV_HOST_TEST=ON
include(FetchContent)
FetchContent_Declare(whisper
  GIT_REPOSITORY https://github.com/ggerganov/whisper.cpp
  GIT_TAG 6266a9f9e56a5b925e9892acf650f3eb1245814d)
FetchContent_GetProperties(whisper)
if(NOT whisper_POPULATED)
  FetchContent_Populate(whisper)
endif()
set(W ${whisper_SOURCE_DIR})

set(CMAKE_C_STANDARD 11)
set(CMAKE_CXX_STANDARD 17)

add_library(siteteamwhisper SHARED
  ${W}/src/whisper.cpp
  ${W}/ggml/src/ggml.c
  ${W}/ggml/src/ggml-cpu.c
  ${W}/ggml/src/ggml-aarch64.c
  ${W}/ggml/src/ggml-alloc.c
  ${W}/ggml/src/ggml-backend.cpp
  ${W}/ggml/src/ggml-quants.c
  ${CMAKE_CURRENT_SOURCE_DIR}/stv_core.cpp
  ${CMAKE_CURRENT_SOURCE_DIR}/jni.cpp)

target_include_directories(siteteamwhisper PRIVATE ${W} ${W}/src ${W}/include ${W}/ggml/include ${W}/ggml/src)
target_compile_options(siteteamwhisper PRIVATE -O3 -DNDEBUG -ffunction-sections -fdata-sections)
if(NOT STV_HOST_TEST)
  target_compile_options(siteteamwhisper PRIVATE -fvisibility=hidden)
endif()
target_link_options(siteteamwhisper PRIVATE -Wl,--gc-sections)

if(STV_HOST_TEST)
  target_compile_definitions(siteteamwhisper PRIVATE _GNU_SOURCE)   # glibc : affinité CPU utilisée par ggml (Android l'a nativement)
  find_package(JNI REQUIRED)
  target_include_directories(siteteamwhisper PRIVATE ${JNI_INCLUDE_DIRS})
  find_package(Threads REQUIRED)
  target_link_libraries(siteteamwhisper Threads::Threads m)
  # test de bout en bout : vrai modèle + vraie parole, mêmes paramètres que la production
  add_executable(stv_host_test ${CMAKE_CURRENT_SOURCE_DIR}/stv_host_test.cpp)
  target_include_directories(stv_host_test PRIVATE ${W} ${W}/include ${W}/ggml/include ${CMAKE_CURRENT_SOURCE_DIR})
  target_link_libraries(stv_host_test siteteamwhisper)
else()
  find_library(LOG_LIB log)
  target_link_libraries(siteteamwhisper ${LOG_LIB} android)
endif()
