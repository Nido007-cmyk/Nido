// Antes y después de «prepararse mientras se escribe», con el llama.cpp de
// llama.rn 0.13.0-rc.12 y los textos que arma NIDO. Mismo bucle que
// rn-completion.cpp: prefijo común con lo ya leído, seq_rm y llama_decode en
// trozos de n_batch.
#include "llama.h"
#include <nlohmann/json.hpp>
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <string>
#include <vector>
using json = nlohmann::json; using clk = std::chrono::steady_clock;
static double ms(clk::time_point a) { return std::chrono::duration<double, std::milli>(clk::now() - a).count(); }
static long rss() { std::ifstream f("/proc/self/status"); std::string l; while (std::getline(f, l)) if (l.rfind("VmRSS", 0) == 0) return atol(l.c_str() + 6) / 1024; return 0; }
struct M {
  llama_model * model; llama_context * ctx; const llama_vocab * v; std::vector<llama_token> kv; int nb;
  std::vector<llama_token> tok(const std::string & s) { std::vector<llama_token> t(s.size() + 8); int n = llama_tokenize(v, s.c_str(), s.size(), t.data(), t.size(), llama_vocab_get_add_bos(v), true); t.resize(n); return t; }
  int read(const std::vector<llama_token> & t, bool logits) { // devuelve cuántos leyó
    size_t c = 0; while (c < kv.size() && c < t.size() && kv[c] == t[c]) c++;
    if (c == t.size() && logits) c--;
    if (!llama_memory_seq_rm(llama_get_memory(ctx), 0, c, -1)) { llama_memory_clear(llama_get_memory(ctx), true); c = 0; }
    int leidos = t.size() - c; std::vector<llama_token> w = t;
    for (size_t p = c; p < w.size();) { int n = std::min<int>(nb, w.size() - p); if (llama_decode(ctx, llama_batch_get_one(w.data() + p, n))) { fprintf(stderr, "decode\n"); exit(1); } p += n; }
    kv = t; return leidos;
  }
  std::string gen(int n, double * tms) { std::string o; auto t0 = clk::now(); int k = 0;
    for (; k < n; k++) { float * l = llama_get_logits_ith(ctx, -1); int nv = llama_vocab_n_tokens(v); llama_token b = std::max_element(l, l + nv) - l;
      if (llama_vocab_is_eog(v, b)) break; char buf[256]; int m = llama_token_to_piece(v, b, buf, sizeof buf, 0, false); o.append(buf, std::max(0, m)); kv.push_back(b); if (llama_decode(ctx, llama_batch_get_one(&b, 1))) exit(1); }
    if (tms) *tms = k ? ms(t0) / k : 0; return o; }
  std::vector<double> prob() { float * l = llama_get_logits_ith(ctx, -1); int nv = llama_vocab_n_tokens(v); std::vector<double> p(l, l + nv); double mx = *std::max_element(p.begin(), p.end()), z = 0; for (auto & x : p) z += x = std::exp(x - mx); for (auto & x : p) x /= z; return p; }
  void clear() { llama_memory_clear(llama_get_memory(ctx), true); kv.clear(); }
};
static llama_context * mk(llama_model * m, int nb, int th, int par, int nctx) {
  auto cp = llama_context_default_params(); cp.n_ctx = nctx; cp.n_batch = nb; cp.n_ubatch = nb; cp.n_threads = th; cp.n_threads_batch = th; cp.n_seq_max = par; cp.kv_unified = true; cp.type_k = GGML_TYPE_Q8_0; cp.type_v = GGML_TYPE_Q8_0; return llama_init_from_model(m, cp); }
static std::string fill(std::string s, const std::vector<std::string> & a) { for (size_t i = 0; i < a.size(); i++) { std::string k = "{{A" + std::to_string(i + 1) + "}}"; for (size_t p; (p = s.find(k)) != std::string::npos;) s.replace(p, k.size(), a[i]); } return s; }
static double kl(const std::vector<double> & a, const std::vector<double> & b) { double k = 0; for (size_t i = 0; i < a.size(); i++) if (a[i] > 1e-12) k += a[i] * std::log(a[i] / std::max(b[i], 1e-12)); return k; }
int main(int argc, char ** argv) {
  setvbuf(stdout, nullptr, _IOLBF, 0); std::string modo = argv[2]; int th = argc > 3 ? atoi(argv[3]) : 4;
  llama_log_set([](ggml_log_level, const char *, void *) {}, nullptr); llama_backend_init();
  auto mp = llama_model_default_params(); mp.n_gpu_layers = 0; mp.load_mode = LLAMA_LOAD_MODE_NONE;
  auto t0 = clk::now(); M m; m.model = llama_model_load_from_file(argv[1], mp); if (!m.model) return 1; m.v = llama_model_get_vocab(m.model);
  printf("carga_ms=%.0f rss_modelo=%ld MB\n", ms(t0), rss());
  std::string lorem; for (int i = 0; i < 40; i++) lorem += "Una guía explica qué hacer si alguien se quema la mano con agua hirviendo: enfriar con agua corriente durante veinte minutos y no poner hielo. ";
  if (modo == "paralelo") { for (int par : {8, 1}) { long a = rss(); m.ctx = mk(m.model, 128, th, par, 4096); if (!m.ctx) { printf("par=%d no crea\n", par); continue; } m.nb = 128; m.kv.clear(); auto t = m.tok(lorem); t.resize(512); auto q = clk::now(); m.read(t, true); double r = ms(q); double g; m.gen(48, &g); printf("n_parallel=%d ctx+uso=%ld MB lectura=%.1f/s escritura=%.1f/s n_ctx_seq=%u\n", par, rss() - a, 512000 / r, 1000 / g, llama_n_ctx_seq(m.ctx)); llama_free(m.ctx); } return 0; }
  if (modo == "trozos") { m.ctx = mk(m.model, 256, th, 8, 4096); auto t = m.tok(lorem); t.resize(512); for (int v = 0; v < 2; v++) for (int nb : {8, 16, 32, 64, 128, 192, 256}) { m.clear(); m.nb = nb; auto q = clk::now(); m.read(t, false); printf("trozo=%d lectura=%.1f/s\n", nb, 512000 / ms(q)); } return 0; }
  if (modo == "calidad") { m.nb = 128; m.ctx = mk(m.model, 128, th, 8, 4096); json Q = json::parse(std::ifstream("pruebas/velocidad/calidad.json")); int a = 0, b = 0, c = 0, n = 0; double la = 0, lb = 0; long ta = 0, tc = 0;
    for (auto & q : Q) { std::string ok = q["ok"]; auto tiene = [&](const std::string & s) { return s.find(ok) != std::string::npos; }; m.clear(); auto h = m.tok(q["hoy"]); ta += h.size(); m.read(h, true); std::string A = m.gen(48, nullptr);
      auto f = m.tok(q["full"]); m.clear(); m.read(f, true); std::string B = m.gen(48, nullptr);
      m.clear(); auto pre = m.tok(q["pre"]); for (size_t k = 0; k < pre.size();) { k = std::min(pre.size(), k + 32); m.read({pre.begin(), pre.begin() + k}, false); } tc += m.read(f, true); std::string C = m.gen(48, nullptr);
      n++; a += tiene(A); b += tiene(B); c += tiene(C); la += A.size(); lb += C.size(); if (tiene(A) != tiene(C)) printf("  [%s] HOY: %s || DESPUÉS: %s\n", ok.c_str(), A.c_str(), C.c_str()); }
    printf("EXAMEN aciertos de %d: hoy %d, después leído de una vez %d, después por adelantado %d | símbolos al enviar: hoy %ld sin caché, después %ld | largo %.0f y %.0f\n", n, a, b, c, ta / n, tc / n, la / n, lb / n); return 0; }
  json J = json::parse(std::ifstream("pruebas/velocidad/prompts.json")); m.nb = 128; m.ctx = mk(m.model, 128, th, 8, 4096);
  int iguales = 0, total = 0, control = 0; double klA = 0, klC = 0;
  for (auto & c : J) { std::string name = c["name"], pub = c["pub"]; std::vector<std::string> A, B; auto tp = m.tok(pub); std::string f = "/tmp/pub.bin";
    // el fichero del tramo público, como lo deja la primera vez
    m.clear(); auto q = clk::now(); m.read(tp, false); double lee = ms(q); q = clk::now(); llama_state_save_file(m.ctx, f.c_str(), tp.data(), tp.size()); double guarda = ms(q); m.clear(); q = clk::now(); std::vector<llama_token> tl(4096); size_t nt = 0; llama_state_load_file(m.ctx, f.c_str(), tl.data(), tl.size(), &nt); double trae = ms(q);
    printf("## %s: tramo fijo %zu tokens: leerlo %.0f ms, guardarlo %.0f ms, traerlo %.0f ms\n", name.c_str(), tp.size(), lee, guarda, trae);
    std::vector<std::array<double, 2>> antes; m.clear();
    if (name == "herramientas") { auto t = m.tok(c["turns"][0]["full"]); q = clk::now(); int n = m.read(t, true); double a = ms(q); m.clear(); llama_state_load_file(m.ctx, f.c_str(), tl.data(), tl.size(), &nt); m.kv.assign(tl.begin(), tl.begin() + nt); q = clk::now(); int n2 = m.read(t, true); printf("%s antes: %d tokens %.0f ms | después: %d tokens %.0f ms\n", name.c_str(), n, a, n2, trae + ms(q)); continue; }
    double g = 0; for (auto & t : c["turns"]) { auto x = m.tok(fill(t["hoy"], A)); q = clk::now(); int n = m.read(x, true); antes.push_back({(double) n, ms(q)}); A.push_back(m.gen(100, &g)); }
    m.clear(); llama_state_load_file(m.ctx, f.c_str(), tl.data(), tl.size(), &nt); m.kv.assign(tl.begin(), tl.begin() + nt); int i = 0;
    for (auto & t : c["turns"]) { auto pre = m.tok(fill(t["pre"], A)); q = clk::now(); int adel = 0; size_t base = 0; while (base < m.kv.size() && base < pre.size() && m.kv[base] == pre[base]) base++;
      for (size_t k = base; k < pre.size();) { k = std::min(pre.size(), k + 32); adel += m.read({pre.begin(), pre.begin() + k}, false); } double esc = ms(q);
      auto x = m.tok(fill(t["full"], A)); q = clk::now(); int n = m.read(x, true); double d = ms(q); auto pa = m.prob(); std::string o = m.gen(100, &g); total++;
      // control: el mismo texto leído de una vez, y otra vez con otro tamaño de trozo (lo que ya pasa hoy al reutilizar memoria)
      m.clear(); { auto y = m.tok(fill(t["pre"], A)); y.resize(std::min(y.size(), x.size() - 1) / 2 + 1); m.read(y, false); } m.read(x, true); auto pc = m.prob(); std::string oc = m.gen(100, nullptr); m.nb = 128;
      m.clear(); m.read(x, true); auto pf = m.prob(); std::string of = m.gen(100, nullptr); bool ig = o == of; iguales += ig; control += oc == of; klA += kl(pf, pa); klC += kl(pf, pc);
      printf("%s turno %d antes: %.0f tokens %.0f ms | después: %d tokens %.0f ms (mientras escribe: %d tokens %.0f ms) %s\n", name.c_str(), i + 1, antes[i][0], antes[i][1], n, d, adel, esc, ig ? "=" : "≠");
      printf("   HOY: %s\n   DESPUÉS: %s\n", A[i].substr(0, 330).c_str(), o.substr(0, 330).c_str()); i++; }
    printf("   escritura %.1f/s\n", 1000 / g); fflush(stdout); }
  printf("respuestas idénticas a leerlo de una vez: por adelantado %d, partido una sola vez, como ya hace hoy al seguir una charla %d, de %d. Diferencia media (KL): %.5f y %.5f\n", iguales, control, total, klA / total, klC / total);
}
