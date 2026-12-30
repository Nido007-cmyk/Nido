/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Los míos»: avisar de que se está bien, la ficha propia, el plan de la
 * familia y la mochila con lo que caduca.
 *
 * Nada sale del teléfono sin un toque en Enviar, con el mensaje y los
 * destinatarios a la vista. Los mensajes van de NIDO a NIDO, así que solo llegan
 * a quien esté cerca o cuando lo esté: la pantalla lo dice y ofrece el SMS.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { formatDay, onDay } from "../agent/loop/toolRouter";
import { deleteReminder, saveReminderWithStatus } from "../agent/memory/memoryStore";
import {
  CARD_FIELDS,
  cardIsEmpty,
  dayOf,
  daysLeft,
  expiryFrom,
  kitReminderAt,
  kitState,
  MAX_CARD_CONTACTS,
  MAX_KIT_ITEMS,
  MAX_NOTE,
  openPart,
  PLAN_FIELDS,
  planIsEmpty,
  safeMessage,
  smsLink,
  sortKit,
  type Family,
  type FamilyContact,
  type KitItem,
  type SafeState,
} from "../family/family";
import { loadFamily, saveFamily } from "../family/familyStore";
import { KIT_DAYS, KIT_SOURCE, MAX_PEOPLE, starterKit, type Household } from "../family/starterKit";
import { sendToMany, type SafeResult } from "../family/safeNotice";
import { cancelReminderNotification, scheduleReminderNotification } from "../notify/notifications";
import type { P2PContact } from "../p2p/store";
import { displayLang, type DisplayLang } from "../utils/safeFormat";
import { openAndExpectReturn } from "../utils/systemDialogs";
import type { IconName } from "./components/icons/NidoIcon";
import { MyCardView } from "./emergency/MyCard";
import { Banner } from "./kit/Banner";
import { Button } from "./kit/Button";
import { Card } from "./kit/Card";
import { Checkbox } from "./kit/Checkbox";
import { Dialog } from "./kit/Dialog";
import { ListRow } from "./kit/ListRow";
import { SectionHeader } from "./kit/SectionHeader";
import { SegmentedControl } from "./kit/SegmentedControl";
import { TextField } from "./kit/TextField";
import { space, useKit } from "./kit/theme";
import { Toast, type ToastTone } from "./kit/Toast";
import { TopBar } from "./kit/TopBar";

type View_ = "home" | "safe" | "card" | "plan" | "kit" | "item";

export interface FamilyScreenProps {
  onClose: () => void;
  /** Abre los mensajes NIDO: para emparejar a alguien, o para que salga lo que espera. */
  onOpenNido: () => void;
}

/** Los contactos vivos y no bloqueados. null: no se pudieron leer. */
async function readContacts(): Promise<P2PContact[] | null> {
  try {
    const { listContacts } = await import("../p2p/store");
    return (await listContacts()).filter((c) => c.blockedAt === null);
  } catch (e) {
    console.warn(`[los míos] contactos: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

const longDay = (isoDay: string, lang: DisplayLang) => {
  const d = dayOf(isoDay);
  return `${formatDay(d, lang)}${lang === "en" ? "," : " de"} ${d.getFullYear()}`;
};
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** Con su artículo: «el domingo, 27 de…», «on Sunday…», «no domingo…», «na sexta-feira…». */
const onLongDay = (isoDay: string, lang: DisplayLang) => {
  const d = dayOf(isoDay);
  return `${onDay(d, lang)}${lang === "en" ? "," : " de"} ${d.getFullYear()}`;
};

export function FamilyScreen({ onClose, onOpenNido }: FamilyScreenProps) {
  const kit = useKit();
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const [view, setView] = useState<View_>("home");
  const [family, setFamily] = useState<Family | null>(null);
  const [broken, setBroken] = useState(false);
  const [contacts, setContacts] = useState<P2PContact[] | null>(null);
  const [item, setItem] = useState<KitItem | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: ToastTone } | null>(null);

  useEffect(() => {
    let live = true;
    loadFamily().then(
      (f) => live && setFamily(f),
      (e: unknown) => {
        console.warn(`[los míos] ${e instanceof Error ? e.message : String(e)}`);
        if (live) setBroken(true);
      },
    );
    void readContacts().then((c) => live && setContacts(c));
    return () => {
      live = false;
    };
  }, []);

  /** Guarda y se queda con lo guardado. false: no se pudo, y ya se dijo. */
  const save = useCallback(
    async (next: Family, said?: string): Promise<boolean> => {
      try {
        const r = await saveFamily(next);
        setFamily(r.family);
        if (!r.openCard) setToast({ text: t("family.card.openFailed"), tone: "error" });
        else if (said) setToast({ text: said, tone: "success" });
        return true;
      } catch (e) {
        console.warn(`[los míos] no se guardó: ${e instanceof Error ? e.message : String(e)}`);
        setToast({ text: t("family.saveFailed"), tone: "error" });
        return false;
      }
    },
    [t],
  );

  /** Hay algo escrito sin guardar en el formulario abierto. */
  const unsaved = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const leave = useCallback(() => {
    unsaved.current = false;
    setLeaving(false);
    setView(view === "item" ? "kit" : "home");
  }, [view]);
  const back = useCallback(() => {
    if (view === "home") return onClose();
    // Volver atrás borraba en silencio una ficha recién escrita.
    if (unsaved.current) return setLeaving(true);
    leave();
  }, [view, onClose, leave]);
  const onChanged = useCallback((changed: boolean) => {
    unsaved.current = changed;
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  const body = (f: Family) => {
    switch (view) {
      case "safe":
        return <Safe family={f} contacts={contacts} lang={lang} onRemember={(notify) => void save({ ...f, notify })} onOpenNido={onOpenNido} onTrouble={(text) => setToast({ text, tone: "error" })} />;
      case "card":
        return <CardForm family={f} onChanged={onChanged} onSave={async (card) => { if (await save({ ...f, card }, t("family.saved"))) setView("home"); }} />;
      case "plan":
        return <PlanForm family={f} onChanged={onChanged} onSave={async (plan) => { if (await save({ ...f, plan }, t("family.saved"))) setView("home"); }} />;
      case "kit":
        return (
          <Kit
            family={f}
            lang={lang}
            onOpen={(k) => { setItem(k); setView("item"); }}
            onStart={(home) => {
              const lines = starterKit(home).map(({ item: x, amount }, i) => ({
                id: `k${Date.now()}-${i}`,
                name: t(`family.kit.list.${x}`),
                amount: amount ? t(`family.kit.amounts.${amount.unit}`, { n: amount.n, days: KIT_DAYS }) : "",
                expires: "",
                reminderId: null,
              }));
              void save({ ...f, kit: lines });
            }}
          />
        );
      case "item":
        return (
          <ItemForm
            item={item}
            onChanged={onChanged}
            lang={lang}
            onDelete={async (k) => {
              if (!(await save({ ...f, kit: f.kit.filter((x) => x.id !== k.id) }, t("family.kit.deleted")))) return;
              await dropReminder(k.reminderId);
              setView("kit");
            }}
            onSave={async (k, remind) => {
              const at = remind && k.expires ? kitReminderAt(k.expires, new Date()) : null;
              const reminder = at ? await setReminder(t("family.kit.reminderText", { name: k.name, onDay: onLongDay(k.expires, lang) }), at) : null;
              const next = { ...k, reminderId: reminder?.id ?? null };
              const others = f.kit.filter((x) => x.id !== k.id);
              const how = !reminder ? "savedNoReminder" : reminder.rings ? "savedRings" : "savedSilent";
              const said = at ? t(`family.kit.${how}`, { day: formatDay(at, lang), onDay: onDay(at, lang) }) : t("family.saved");
              const saved = await save({ ...f, kit: [...others, next] }, said);
              // El aviso viejo se quita al final, y si no se guardó, el nuevo: que nunca queden dos ni ninguno.
              await dropReminder(saved ? k.reminderId : next.reminderId);
              if (saved) setView("kit");
            }}
          />
        );
      default:
        return <Home family={f} contacts={contacts} onGo={setView} />;
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: kit.c.bgPage }]} testID="family-screen">
      <TopBar title={t(view === "home" ? "family.title" : `family.${view}.title`)} onBack={back} />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView key={view} contentContainerStyle={[styles.content, { paddingBottom: space[8] }]} keyboardShouldPersistTaps="handled">
          {broken ? <Banner tone="danger" message={t("family.unreadable")} testID="family-broken" /> : family ? body(family) : null}
        </ScrollView>
      </KeyboardAvoidingView>
      {toast ? <Toast message={toast.text} tone={toast.tone} onHide={() => setToast(null)} /> : null}
      <Dialog
        visible={leaving}
        title={t("family.leave.title")}
        message={t("family.leave.body")}
        actions={[
          { label: t("family.leave.stay"), onPress: () => setLeaving(false), testID: "leave-stay" },
          { label: t("family.leave.go"), onPress: leave, testID: "leave-go" },
        ]}
        onDismiss={() => setLeaving(false)}
        testID="family-leave"
      />
    </View>
  );
}

/** Avisa de si lo escrito difiere de lo guardado; al salir del formulario, deja de contar. */
function useChanged(now: unknown, onChanged: (changed: boolean) => void): void {
  const text = JSON.stringify(now);
  const first = useRef(text);
  useEffect(() => onChanged(text !== first.current), [text, onChanged]);
  useEffect(() => () => onChanged(false), [onChanged]);
}

async function dropReminder(id: string | null): Promise<void> {
  if (!id) return;
  try {
    await cancelReminderNotification(id);
    await deleteReminder(id);
  } catch (e) {
    console.warn(`[los míos] el recordatorio viejo no se quitó: ${e instanceof Error ? e.message : String(e)}`);
  }
}
async function setReminder(text: string, at: Date): Promise<{ id: string; rings: boolean } | null> {
  try {
    const { reminder } = await saveReminderWithStatus({ text, dueAt: at.toISOString() });
    return { id: reminder.id, rings: await scheduleReminderNotification(reminder.id, reminder.text, at) };
  } catch (e) {
    console.warn(`[los míos] el recordatorio no se puso: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

// ---------------------------------------------------------------- portada

function Home({ family, contacts, onGo }: { family: Family; contacts: P2PContact[] | null; onGo: (v: View_) => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const now = new Date();
  const old = family.kit.filter((k) => kitState(k, now) === "expired").length;
  const soon = family.kit.filter((k) => kitState(k, now) === "soon").length;
  const row = (v: View_, icon: IconName, subtitle: string, last = false) => (
    <ListRow icon={icon} title={t(`family.${v}.title`)} subtitle={subtitle} onPress={() => onGo(v)} divider={!last} testID={`family-${v}`} />
  );
  return (
    <>
      <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t("family.intro")}</Text>
      <Button label={t("family.safe.title")} icon="check" onPress={() => onGo("safe")} fullWidth testID="family-safe" accessibilityHint={t("family.safe.hint")} />
      {contacts && contacts.length === 0 ? <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("family.safe.hint")}</Text> : null}
      <View>
        {row("card", "heart-pulse", cardIsEmpty(family.card) ? t("family.card.hint") : t(openPart(family.card) ? "family.card.isOpen" : "family.card.isClosed"))}
        {row("plan", "map", t(planIsEmpty(family.plan) ? "family.plan.hint" : "family.plan.ready"))}
        {row("kit", "nest", old + soon > 0 ? t("family.kit.attention", { old, soon }) : family.kit.length > 0 ? family.kit.length === 1 ? t("family.kit.countOne") : t("family.kit.count", { n: family.kit.length }) : t("family.kit.hint"), true)}
      </View>
      <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("family.private")}</Text>
    </>
  );
}

// ------------------------------------------------------------- «Estoy bien»

function Safe({ family, contacts, lang, onRemember, onOpenNido, onTrouble }: { family: Family; contacts: P2PContact[] | null; lang: DisplayLang; onRemember: (pks: string[]) => void; onOpenNido: () => void; onTrouble: (text: string) => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const [state, setState] = useState<SafeState>("ok");
  const [note, setNote] = useState("");
  // Los de la última vez que siguen en la lista. Con un solo contacto no hay a quién elegir: ya sale marcado.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const chosen = useMemo(() => {
    if (picked) return picked;
    const all = (contacts ?? []).map((c) => c.pkHex);
    return new Set(all.length === 1 ? all : family.notify.filter((pk) => all.includes(pk)));
  }, [picked, contacts, family.notify]);
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState<SafeResult[] | null>(null);
  const text = safeMessage(state, note, lang);
  const to = useMemo(() => (contacts ?? []).filter((c) => chosen.has(c.pkHex)), [contacts, chosen]);
  const sms = smsLink([...family.card.contacts, family.plan.outside], text);

  const send = async () => {
    if (sending || to.length === 0) return;
    setSending(true);
    try {
      const { getSharedNidoMessenger } = await import("../services/nidoMessenger");
      setResults(await sendToMany(getSharedNidoMessenger(), to, text));
      onRemember(to.map((c) => c.pkHex));
    } catch (e) {
      console.warn(`[estoy bien] ${e instanceof Error ? e.message : String(e)}`);
      onTrouble(t("family.safe.failed"));
    } finally {
      setSending(false);
    }
  };
  const openSms = () => {
    if (sms) openAndExpectReturn(() => Linking.openURL(sms)).catch(() => onTrouble(t("family.safe.smsFailed")));
  };

  return (
    <>
      <SegmentedControl
        options={[
          { value: "ok" as const, label: t("family.safe.ok"), testID: "safe-ok" },
          { value: "help" as const, label: t("family.safe.help"), testID: "safe-help" },
        ]}
        value={state}
        onChange={(v) => { setState(v); setResults(null); }}
        accessibilityLabel={t("family.safe.title")}
      />
      {state === "help" ? <Banner tone="danger" message={t("family.safe.helpWarning")} testID="safe-help-warning" /> : null}
      <TextField label={t("family.safe.note")} hint={t("family.safe.noteHint")} value={note} onChangeText={(v) => { setNote(v); setResults(null); }} maxLength={MAX_NOTE} variant="multi" testID="safe-note" />
      <Card>
        <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("family.safe.preview")}</Text>
        <Text style={[kit.text("body"), { color: kit.c.textPrimary }]} testID="safe-text">{text}</Text>
      </Card>

      <SectionHeader title={t("family.safe.who")} />
      {contacts === null ? (
        <Banner tone="warning" message={t("family.safe.noList")} />
      ) : contacts.length === 0 ? (
        <Banner tone="info" message={t("family.safe.nobody")} action={{ label: t("family.safe.openNido"), onPress: onOpenNido }} testID="safe-nobody" />
      ) : (
        <View>
          {contacts.map((c) => (
            <Checkbox
              key={c.pkHex}
              label={c.name}
              checked={chosen.has(c.pkHex)}
              disabled={sending}
              onChange={(on) => {
                setResults(null);
                const next = new Set(chosen);
                if (on) next.add(c.pkHex);
                else next.delete(c.pkHex);
                setPicked(next);
              }}
              testID={`safe-to-${c.pkHex.slice(0, 8)}`}
            />
          ))}
        </View>
      )}
      <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("family.safe.reach")}</Text>
      {results ? (
        <Card testID="safe-results">
          <View accessibilityLiveRegion="polite" style={styles.gap}>
            {results.map((r) => (
              <Text key={r.pkHex} style={[kit.text("body"), { color: r.outcome === "failed" ? kit.c.dangerText : kit.c.textPrimary }]}>
                {t(`family.safe.result.${r.outcome}`, { name: r.name })}
              </Text>
            ))}
            {results.some((r) => r.outcome === "waiting") ? <Button label={t("family.safe.openNido")} variant="tertiary" onPress={onOpenNido} /> : null}
          </View>
        </Card>
      ) : (
        <Button label={to.length === 0 ? t("family.safe.pickSomeone") : to.length === 1 ? t("family.safe.sendOne", { name: to[0].name }) : t("family.safe.send", { n: to.length })} icon="send" onPress={() => void send()} disabled={to.length === 0} loading={sending} fullWidth testID="safe-send" />
      )}
      {sms ? (
        <>
          <Button label={t("family.safe.sms")} icon="phone" variant="secondary" onPress={openSms} fullWidth testID="safe-sms" />
          <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("family.safe.smsHint")}</Text>
        </>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------------ ficha

function ContactFields({ value, onChange, idx }: { value: FamilyContact; onChange: (c: FamilyContact) => void; idx: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.pair}>
      <View style={styles.flex}>
        <TextField label={t("family.contactName")} value={value.name} onChangeText={(name) => onChange({ ...value, name })} maxLength={40} testID={`contact-name-${idx}`} />
      </View>
      <View style={styles.flex}>
        <TextField label={t("family.contactPhone")} value={value.phone} onChangeText={(phone) => onChange({ ...value, phone })} maxLength={24} keyboardType="phone-pad" testID={`contact-phone-${idx}`} />
      </View>
    </View>
  );
}

function CardForm({ family, onSave, onChanged }: { family: Family; onChanged: (changed: boolean) => void; onSave: (card: Family["card"]) => Promise<void> }) {
  const kit = useKit();
  const { t } = useTranslation();
  const [card, setCard] = useState(family.card);
  useChanged(card, onChanged);
  const shown = openPart(card);
  const people = [...card.contacts, ...(card.contacts.length < MAX_CARD_CONTACTS ? [{ name: "", phone: "" }] : [])];
  const hide = (f: Family["card"]["hidden"][number], on: boolean) => setCard((c) => ({ ...c, hidden: on ? c.hidden.filter((x) => x !== f) : [...c.hidden, f] }));
  const filled = CARD_FIELDS.filter((f) => card[f].trim());
  const hasPeople = card.contacts.some((c) => c.name.trim() || c.phone.trim());
  return (
    <>
      <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t("family.card.intro")}</Text>
      {CARD_FIELDS.map((f) => (
        <TextField key={f} label={t(`family.card.fields.${f}`)} hint={f === "medicines" || f === "allergies" ? t(`family.card.hints.${f}`) : undefined} value={card[f]} onChangeText={(v) => setCard((c) => ({ ...c, [f]: v }))} maxLength={200} testID={`card-${f}`} />
      ))}
      <SectionHeader title={t("family.card.people")} />
      {people.map((p, i) => (
        <ContactFields key={i} idx={String(i)} value={p} onChange={(next) => setCard((c) => { const list = [...c.contacts]; list[i] = next; return { ...c, contacts: list }; })} />
      ))}
      <SectionHeader title={t("family.card.openTitle")} />
      <ListRow title={t("family.card.open")} subtitle={t("family.card.openHint")} toggle={{ value: card.open, onValueChange: (open) => setCard((c) => ({ ...c, open })), tone: "warning" }} divider={false} testID="card-open" />
      {card.open ? (
        <>
          <View>
            {filled.map((f) => (
              <Checkbox key={f} label={t(`family.card.fields.${f}`)} checked={!card.hidden.includes(f)} onChange={(on) => hide(f, on)} testID={`card-show-${f}`} />
            ))}
            {hasPeople ? <Checkbox label={t("family.card.people")} checked={!card.hidden.includes("contacts")} onChange={(on) => hide("contacts", on)} testID="card-show-contacts" /> : null}
          </View>
          <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("family.card.looksLike")}</Text>
          {shown ? <MyCardView card={shown} testID="card-preview" /> : <Banner tone="info" message={t("family.card.nothingShown")} />}
        </>
      ) : null}
      <Button label={t("family.save")} icon="check" onPress={() => void onSave(card)} fullWidth testID="card-save" />
    </>
  );
}

// ------------------------------------------------------------------- plan

function PlanForm({ family, onSave, onChanged }: { family: Family; onChanged: (changed: boolean) => void; onSave: (plan: Family["plan"]) => Promise<void> }) {
  const kit = useKit();
  const { t } = useTranslation();
  const [plan, setPlan] = useState(family.plan);
  useChanged(plan, onChanged);
  return (
    <>
      <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t("family.plan.intro")}</Text>
      {PLAN_FIELDS.slice(0, 2).map((f) => (
        <TextField key={f} label={t(`family.plan.fields.${f}`)} hint={t(`family.plan.hints.${f}`)} value={plan[f]} onChangeText={(v) => setPlan((p) => ({ ...p, [f]: v }))} variant="multi" maxLength={400} testID={`plan-${f}`} />
      ))}
      <SectionHeader title={t("family.plan.outside")} />
      <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("family.plan.outsideHint")}</Text>
      <ContactFields idx="outside" value={plan.outside} onChange={(outside) => setPlan((p) => ({ ...p, outside }))} />
      {PLAN_FIELDS.slice(2).map((f) => (
        <TextField key={f} label={t(`family.plan.fields.${f}`)} hint={t(`family.plan.hints.${f}`)} value={plan[f]} onChangeText={(v) => setPlan((p) => ({ ...p, [f]: v }))} variant="multi" maxLength={400} testID={`plan-${f}`} />
      ))}
      <Button label={t("family.save")} icon="check" onPress={() => void onSave(plan)} fullWidth testID="plan-save" />
    </>
  );
}

// ---------------------------------------------------------------- mochila

function Kit({ family, lang, onOpen, onStart }: { family: Family; lang: DisplayLang; onOpen: (k: KitItem | null) => void; onStart: (h: Household) => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const now = new Date();
  const items = sortKit(family.kit);
  const when = (k: KitItem): string => {
    const state = kitState(k, now);
    const day = k.expires ? longDay(k.expires, lang) : "";
    const left = k.expires ? daysLeft(k.expires, now) : 0;
    if (state === "soon") return left === 0 ? t("family.kit.state.today") : left === 1 ? t("family.kit.state.tomorrow") : t("family.kit.state.soon", { n: left, day });
    return t(`family.kit.state.${state}`, { day, onDay: k.expires ? onLongDay(k.expires, lang) : "" });
  };
  return (
    <>
      <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t("family.kit.intro")}</Text>
      {items.length > 0 ? (
        <View>
          {items.map((k, i) => {
            const state = kitState(k, now);
            return (
              <ListRow
                key={k.id}
                icon={state === "expired" ? "error" : state === "soon" ? "warning" : k.reminderId ? "bell" : "check"}
                title={k.amount ? `${k.name} · ${k.amount}` : k.name}
                subtitle={when(k)}
                divider={i < items.length - 1}
                onPress={() => onOpen(k)}
                testID={`kit-item-${i}`}
              />
            );
          })}
        </View>
      ) : null}
      {items.length < MAX_KIT_ITEMS ? <Button label={t("family.kit.add")} icon="add" onPress={() => onOpen(null)} fullWidth testID="kit-add" /> : <Banner tone="info" message={t("family.kit.full", { n: MAX_KIT_ITEMS })} />}
      {items.length === 0 ? <Starter lang={lang} onStart={onStart} /> : null}
    </>
  );
}

/** Cuántos sois y quién va: con eso la lista sale con sus cantidades. */
function Starter({ lang, onStart }: { lang: DisplayLang; onStart: (h: Household) => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const [home, setHome] = useState<Omit<Household, "people">>({ baby: false, children: false, pets: false });
  const [people, setPeople] = useState("2");
  const n = Math.min(MAX_PEOPLE, Number(people) || 0);
  return (
    <>
      <SectionHeader title={t("family.kit.starter")} />
      <TextField label={t("family.kit.people")} value={people} onChangeText={(v) => setPeople(v.replace(/\D/g, ""))} keyboardType="number-pad" maxLength={2} testID="kit-people" />
      {(["baby", "children", "pets"] as const).map((k) => (
        <Checkbox key={k} label={t(`family.kit.${k}`)} checked={home[k]} onChange={(on) => setHome((h) => ({ ...h, [k]: on }))} testID={`kit-${k}`} />
      ))}
      <Button label={t("family.kit.addBasics")} variant="secondary" disabled={n < 1} onPress={() => onStart({ ...home, people: n })} fullWidth testID="kit-basics" />
      <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("family.kit.source", { page: KIT_SOURCE.page, onDay: onLongDay(KIT_SOURCE.read, lang), days: KIT_DAYS })}</Text>
    </>
  );
}

function ItemForm({ item, lang, onSave, onDelete, onChanged }: { item: KitItem | null; onChanged: (changed: boolean) => void; lang: DisplayLang; onSave: (k: KitItem, remind: boolean) => Promise<void>; onDelete: (k: KitItem) => Promise<void> }) {
  const kit = useKit();
  const { t } = useTranslation();
  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item?.amount ?? "");
  const [y, m, d] = item?.expires ? item.expires.split("-") : ["", "", ""];
  const [day, setDay] = useState(d);
  const [month, setMonth] = useState(m);
  const [year, setYear] = useState(y);
  const [remind, setRemind] = useState(item ? item.reminderId !== null || !item.expires : true);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  useChanged([name, amount, day, month, year, remind], onChanged);
  const dated = Boolean(day.trim() || month.trim() || year.trim());
  const expires = dated ? expiryFrom(day, month, year) : "";
  const at = expires ? kitReminderAt(expires, new Date()) : null;
  const run = async (what: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    await what().finally(() => setBusy(false));
  };
  const number = (label: string, value: string, set: (v: string) => void, max: number, testID: string) => (
    <View style={styles.flex}>
      <TextField label={label} value={value} onChangeText={set} keyboardType="number-pad" maxLength={max} testID={testID} />
    </View>
  );
  return (
    <>
      <TextField label={t("family.item.name")} value={name} onChangeText={setName} maxLength={60} error={tried && !name.trim() ? t("family.item.nameMissing") : undefined} testID="item-name" />
      <TextField label={t("family.item.amount")} hint={t("family.item.amountHint")} value={amount} onChangeText={setAmount} maxLength={30} testID="item-amount" />
      <SectionHeader title={t("family.item.expires")} />
      <View style={styles.pair}>
        {number(t("family.item.day"), day, setDay, 2, "item-day")}
        {number(t("family.item.month"), month, setMonth, 2, "item-month")}
        {number(t("family.item.year"), year, setYear, 4, "item-year")}
      </View>
      <Text style={[kit.text("caption"), { color: expires === null && tried ? kit.c.dangerText : kit.c.textSecondary }]} testID="item-date">
        {expires ? longDay(expires, lang) : expires === null && tried ? t("family.item.badDate") : t("family.item.dateHint")}
      </Text>
      {expires ? (
        <ListRow
          icon="bell"
          title={t("family.item.remind")}
          subtitle={at ? capital(t("family.item.remindOn", { onDay: onDay(at, lang) })) : t("family.item.tooLate")}
          toggle={{ value: remind && at !== null, onValueChange: setRemind }}
          disabled={at === null}
          divider={false}
          testID="item-remind"
        />
      ) : null}
      <Button
        label={t("family.save")}
        icon="check"
        loading={busy}
        onPress={() => {
          setTried(true);
          if (!name.trim() || expires === null) return;
          void run(() => onSave({ id: item?.id ?? `k${Date.now()}`, name: name.trim(), amount: amount.trim(), expires, reminderId: item?.reminderId ?? null }, remind));
        }}
        fullWidth
        testID="item-save"
      />
      {item ? <Button label={t("family.item.delete")} icon="delete" variant="tertiary" onPress={() => void run(() => onDelete(item))} fullWidth testID="item-delete" /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space[4], gap: space[3] },
  gap: { gap: space[2] },
  pair: { flexDirection: "row", gap: space[2] },
});
