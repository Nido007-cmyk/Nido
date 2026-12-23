// Medida de la parada durante la lectura de la pregunta: mismo bucle que
// rn-completion.cpp de llama.rn 0.13.0-rc.12 (llama_decode en trozos de
// n_batch y la comprobación de «interrumpido» después de cada trozo).
#include "llama.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>
#include <algorithm>
using clk = std::chrono::steady_clock;
static double ms(clk::time_point a, clk::time_point b) { return std::chrono::duration<double, std::milli>(b - a).count(); }
int main(int argc, char ** argv) {
  if (argc < 6) { fprintf(stderr, "uso: medida modelo.gguf n_batch n_ubatch hilos repeticiones [tokens]\n"); return 2; }
  const char * path = argv[1]; int nb = atoi(argv[2]), nub = atoi(argv[3]), nth = atoi(argv[4]), reps = atoi(argv[5]);
  int want = argc > 6 ? atoi(argv[6]) : 1500;
  llama_log_set([](ggml_log_level, const char *, void *) {}, nullptr);
  llama_backend_init();
  auto mp = llama_model_default_params(); mp.n_gpu_layers = 0; mp.load_mode = LLAMA_LOAD_MODE_NONE;
  llama_model * model = llama_model_load_from_file(path, mp);
  if (!model) { fprintf(stderr, "no carga el modelo\n"); return 1; }
  auto cp = llama_context_default_params(); cp.n_ctx = 4096; cp.n_batch = nb; cp.n_ubatch = nub;
  cp.n_threads = nth; cp.n_threads_batch = nth; cp.type_k = GGML_TYPE_Q8_0; cp.type_v = GGML_TYPE_Q8_0;
  llama_context * ctx = llama_init_from_model(model, cp);
  if (!ctx) { fprintf(stderr, "no crea el contexto\n"); return 1; }
  const llama_vocab * vocab = llama_model_get_vocab(model);
  std::string text;
  while ((int) text.size() < want * 5) text += "Una guía de primeros auxilios explica qué hacer si alguien se quema la mano con agua hirviendo: enfriar con agua corriente durante veinte minutos, quitar anillos y no poner hielo. ";
  std::vector<llama_token> tok(text.size() + 16);
  int n = llama_tokenize(vocab, text.c_str(), text.size(), tok.data(), tok.size(), true, false);
  if (n < 0) { fprintf(stderr, "tokenize\n"); return 1; }
  n = std::min(n, want); tok.resize(n);
  printf("modelo=%s n_batch=%d n_ubatch=%d hilos=%d tokens=%d\n", path, nb, nub, nth, n);
  for (int r = 0; r < reps; r++) {
    llama_memory_clear(llama_get_memory(ctx), true);
    std::vector<double> trozos; auto t0 = clk::now();
    for (int p = 0; p < n; ) {
      int ne = std::min(nb, n - p); auto a = clk::now();
      if (llama_decode(ctx, llama_batch_get_one(tok.data() + p, ne))) { fprintf(stderr, "decode\n"); return 1; }
      trozos.push_back(ms(a, clk::now())); p += ne;
    }
    double tot = ms(t0, clk::now()); double mx = *std::max_element(trozos.begin(), trozos.end());
    // Parada pulsada en un instante al azar de la lectura: espera hasta el final del trozo en curso.
    double espera = 0; for (double t : trozos) espera += t * t / 2; espera /= tot;
    printf("rep=%d lectura_ms=%.0f tok_s=%.1f trozos=%zu trozo_max_ms=%.0f espera_media_parada_ms=%.0f\n", r, tot, n * 1000.0 / tot, trozos.size(), mx, espera);
    fflush(stdout);
  }
  llama_free(ctx); llama_model_free(model); llama_backend_free();
}
