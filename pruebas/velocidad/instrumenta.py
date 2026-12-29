"""Pone marcas de tiempo en una copia de la app (solo para medir). Vale para antes y después."""
import re
def lee(p): return open(p).read()
def pon(p, s): open(p, 'w').write(s)
def cambia(p, a, b, n=1):
    s = lee(p); assert s.count(a) >= 1, (p, a[:70]); pon(p, s.replace(a, b, n))
pon('vel0.ts', '(globalThis as any).__vel0 = Date.now();\n(globalThis as any).vel = (k: string, o: object = {}) => console.log("VEL " + JSON.stringify({ k, t: Date.now(), ...o }));\n(globalThis as any).vel("js");\n')
s = lee('index.ts'); s = s.replace("import { registerRootComponent }", "import './vel0';\nimport { registerRootComponent }", 1)
s = s.replace('installCrashRecorder();', '(globalThis as any).vel("importado", { ms: Date.now() - (globalThis as any).__vel0 });\nrequire("./velcoste");\ninstallCrashRecorder();', 1); pon('index.ts', s)
cambia('src/ui/ChatScreen.tsx', '      setLoadStatus(null);\n      setReady(true);', '      setLoadStatus(null);\n      setReady(true);\n      (globalThis as any).vel("listo");')
L = 'src/inference/LlamaEngine.ts'
cambia(L, '    let full = "";\n', '    (globalThis as any).vel("pide", { roles: (messages ?? []).map((m) => m.role[0] + m.content.length).join(" "), ultimo: (messages ?? []).slice(-3).map((m) => m.content.slice(0, 60)) });\n    let full = "";\n')
cambia(L, '        nativeTimings = fromNativeTimings(', '        (globalThis as any).vel("gen", (result as any).timings ?? {});\n        nativeTimings = fromNativeTimings(')
cambia(L, '        loadMs: Date.now() - loadStartedAt,', '        loadMs: ((globalThis as any).vel("carga", { m: modelFilename, ms: Date.now() - loadStartedAt }), Date.now() - loadStartedAt),')
C = 'src/ui/chat/chatSend.ts'
cambia(C, '    if (!sendGuardRef.current.tryAcquire()) return;', '    if (!sendGuardRef.current.tryAcquire()) return;\n    (globalThis as any).vel("enviar", { q: query.slice(0, 50) });')
cambia(C, '          firstToken = false;\n', '          firstToken = false;\n          (globalThis as any).vel("primera");\n')
e = lee('scripts/hermes-cost/entry.ts').replace('import "./shim";', '').replace('declare const print: (s: string) => void;', 'const print = (s: string) => { if (!s.startsWith("ok ")) console.log("VELC " + s); };').replace('for (const N of [4000, 8000, 16000])', 'for (const N of [4000])')
s2 = 'export {};\n'
pon('scripts/hermes-cost/entry-vel.ts', e)
pon('velcoste.ts', '''import * as FileSystem from "expo-file-system/legacy";
const V = (globalThis as any).vel;
const F = FileSystem.documentDirectory + "vel-coste";
const M = ["¿Qué es un agujero negro?", "How does photosynthesis work?", "Recuérdame mañana a las 9 llamar al dentista", "Tengo un problema con mi vecino porque pone la música muy alta por las noches y no sé cómo decírselo sin que se enfade, ¿qué me aconsejas?", "Dame tres ideas para una tarde de lluvia con niños", "Estoy pensando en cambiar de trabajo porque me estresa, ".repeat(18)];
async function corre() {
  await FileSystem.deleteAsync(F, { idempotent: true });
  const g = require("./src/routing/emergencyGate"), s = require("./src/agent/loop/safetyAnswers"), i = require("./src/agent/loop/intent"), k = require("./src/agent/smalltalk");
  const fns: Record<string, (q: string) => unknown> = { emergencia: g.isEmergencySituation, salud: g.isHealthQuestion, fijas: (q) => s.matchSafetyAnswer(q, "es", null), intencion: i.classifyIntent };
  for (const vuelta of [1, 2]) for (const q of M) { const r: Record<string, number> = {}; for (const f in fns) { const t = performance.now(); fns[f]!(q + (vuelta > 1 ? " " : "")); r[f] = Math.round((performance.now() - t) * 10) / 10; } V("coste", { vuelta, n: q.length, ...r }); await new Promise((z) => setTimeout(z, 50)); }
  const t = Date.now(); require("./scripts/hermes-cost/entry-vel"); V("coste-fin", { ms: Date.now() - t });
}
setInterval(() => { FileSystem.getInfoAsync(F).then((x) => { if (x.exists) corre().catch((e) => V("coste-error", { e: String(e?.message ?? e) })); }).catch(() => {}); }, 4000);
'''.replace(', k = require("./src/agent/smalltalk")', ''))

A = 'App.tsx'
cambia(A, '      verifyCatalogSignature(MODEL_CATALOG, MANIFEST_SIGNATURE_BASE64);', '      (globalThis as any).vel("llaves");\n      verifyCatalogSignature(MODEL_CATALOG, MANIFEST_SIGNATURE_BASE64);\n      (globalThis as any).vel("firma");')
cambia(A, '      setScreen("locked"); // el gate', '      (globalThis as any).vel("puerta");\n      setScreen("locked"); // el gate')
cambia('src/ui/ChatScreen.tsx', '  useEffect(() => {\n    messagesRef.current = messages;', '  useEffect(() => {\n    (globalThis as any).vel("chat");\n    requestAnimationFrame(() => setTimeout(() => (globalThis as any).vel("escribible"), 0));\n  }, []);\n  useEffect(() => {\n    messagesRef.current = messages;')
import sys
if 'perezosa' in sys.argv:
    s = lee('metro.config.js'); pon('metro.config.js', s.replace('module.exports = config;', 'config.transformer.getTransformOptions = async () => ({ transform: { experimentalImportSupport: true, inlineRequires: true } });\nmodule.exports = config;'))
