/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * KeyLossRecoveryScreen.tsx — NIDO: N4-RECOVERY-UI.
 *
 * The user-visible face of a KeyLossError (code "NIDO_KEY_LOST"): the
 * device's secure key material is gone/corrupt while encrypted databases
 * still exist, and NIDO refused to silently generate a fresh DEK over them.
 *
 * Honesty contract (never violated by this screen):
 * - explains what happened in plain language;
 * - lists the encrypted databases found, by name;
 * - states clearly that data has NOT been deleted;
 * - NEVER implies NIDO can recover the missing key — it cannot;
 * - the reset/recovery path runs ONLY behind an explicit double
 *   confirmation and is wired to the existing
 *   `recoverFromKeyLoss({ confirmed: true })` (archives, never destroys);
 * - never auto-invoked, never a silent fallback.
 *
 * Thin renderer over `keyLossRecovery.ts` (the testable contract). No
 * crypto/storage changes: this file only presents and wires.
 */
import { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";
import { Banner, Button, radius, space, useKit } from "./kit";
import { NidoIcon } from "./components/icons/NidoIcon";
import { KeyLossError } from "../privacy/keyManager";
import { recoverFromKeyLoss } from "../security/secureDatabase";
import { userFacingError } from "./userFacingError";
import {
  advanceRecoveryPhase,
  buildKeyLossViewModel,
  executeKeyLossRecovery,
  type RecoveryAction,
  type RecoveryPhase,
} from "./keyLossRecovery";
import { SPARE } from "./kit/theme";

export interface KeyLossRecoveryScreenProps {
  /** The typed contract — consumed, never re-derived. */
  error: KeyLossError;
  /** Called after a confirmed recovery completes: App re-runs startup. */
  onRecoveryComplete: () => void;
  /** Re-runs the startup gate (the key may have reappeared). */
  onRetryCheck: () => void;
}

export function KeyLossRecoveryScreen({
  error,
  onRecoveryComplete,
  onRetryCheck,
}: KeyLossRecoveryScreenProps) {
  const { t, i18n } = useTranslation();
  const kit = useKit();
  const [phase, setPhase] = useState<RecoveryPhase>("explaining");
  const [failure, setFailure] = useState<string | null>(null);
  const vm = buildKeyLossViewModel(error);

  const go = (action: RecoveryAction) =>
    setPhase((p) => advanceRecoveryPhase(p, action));

  const runRecovery = async () => {
    go("confirm"); // confirming → executing (second explicit gesture)
    setFailure(null);
    try {
      // The ONLY place in the presentation layer that may pass
      // confirmed: true — reachable solely via the double-confirmation
      // machine above.
      await executeKeyLossRecovery({
        recover: (opts) => recoverFromKeyLoss(opts),
      });
      go("succeeded"); // executing → done
      onRecoveryComplete();
    } catch (e) {
      setFailure(userFacingError(t, e, i18n.language));
      go("errored"); // executing → failed (fail-closed: nothing else touched)
    }
  };

  // UI común: la pantalla usa el kit (papel, tinta y botones del tema en
  // curso). Empezar la recuperación es primario; confirmarla es peligro
  // (carmesí), porque archiva las bases cifradas.
  return (
    <ScrollView
      contentContainerStyle={styles.centered}
      style={{ backgroundColor: kit.c.bgPage }}
    >
      <View style={[styles.badge, { backgroundColor: kit.c.warningSoft }]}>
        <NidoIcon name="lock" size={28} color={kit.c.warningIcon} />
      </View>
      <Text accessibilityRole="header" style={[kit.text("titleLg"), styles.center, styles.gapL, { color: kit.c.textPrimary }]}>
        {t(vm.copy.title)}
      </Text>
      <Text style={[kit.text("body"), styles.center, styles.gapM, { color: kit.c.textSecondary }]}>
        {t(vm.copy.whatHappened)}
      </Text>

      <View style={[styles.dbCard, { backgroundColor: kit.c.cardBg, borderColor: kit.c.cardBorder }]}>
        <Text style={[kit.text("label"), styles.gapS, { color: kit.c.textSecondary }]}>
          {t(vm.copy.databasesFound)}
        </Text>
        {vm.databases.map((name) => (
          <View key={name} style={styles.dbRow}>
            <NidoIcon name="memory" size={16} color={kit.c.iconInk} />
            <Text style={[kit.text("mono"), styles.dbName, { color: kit.c.textPrimary }]}>{name}</Text>
          </View>
        ))}
      </View>

      <Text style={[kit.text("body"), styles.center, styles.gapM, { color: kit.c.textSecondary }]}>
        {t(vm.copy.notDeleted)}
      </Text>
      <Banner tone="warning" message={t(vm.copy.cannotRecoverKey)} />

      {phase === "explaining" && (
        <View style={styles.actions}>
          <Button label={t(vm.copy.startRecovery)} onPress={() => go("begin")} fullWidth />
          <Button label={t(vm.copy.checkAgain)} onPress={onRetryCheck} variant="secondary" icon="refresh" fullWidth />
        </View>
      )}

      {phase === "confirming" && (
        <View style={styles.confirmBox}>
          <Text accessibilityRole="header" style={[kit.text("title"), styles.center, styles.gapM, { color: kit.c.textPrimary }]}>
            {t(vm.copy.confirmTitle)}
          </Text>
          <Text style={[kit.text("body"), styles.center, styles.gapM, { color: kit.c.textSecondary }]}>
            {t(vm.copy.confirmBody)}
          </Text>
          <View style={styles.actions}>
            <Button label={t(vm.copy.confirmButton)} onPress={runRecovery} variant="danger" fullWidth />
            <Button label={t(vm.copy.cancel)} onPress={() => go("cancel")} variant="secondary" fullWidth />
          </View>
        </View>
      )}

      {phase === "executing" && (
        <View style={styles.actions}>
          <ActivityIndicator color={kit.c.accent} size="large" />
          <Text style={[kit.text("body"), styles.center, { color: kit.c.textSecondary }]}>
            {t(vm.copy.recovering)}
          </Text>
        </View>
      )}

      {phase === "failed" && (
        <View style={styles.actions}>
          {failure ? (
            <Banner tone="danger" title={t(vm.copy.recoveryFailed)} message={failure} />
          ) : (
            <Banner tone="danger" message={t(vm.copy.recoveryFailed)} />
          )}
          <Button label={t(vm.copy.startRecovery)} onPress={() => go("retry")} icon="refresh" fullWidth />
          <Button label={t(vm.copy.checkAgain)} onPress={onRetryCheck} variant="secondary" fullWidth />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flexGrow: 1,
    alignItems: "stretch",
    justifyContent: "center",
    paddingHorizontal: space[6],
    paddingVertical: space[8],
  },
  center: { textAlign: "center" },
  gapS: { marginBottom: space[2] },
  gapM: { marginBottom: space[4] },
  gapL: { marginBottom: space[5] },
  badge: {
    alignSelf: "center",
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space[4],
  },
  dbCard: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space[4],
    marginBottom: space[4],
  },
  dbRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingVertical: space[1],
  },
  dbName: { flexShrink: 1, ...SPARE },
  actions: {
    alignItems: "stretch",
    gap: space[3],
    marginTop: space[5],
  },
  confirmBox: {
    marginTop: space[5],
  },
});
