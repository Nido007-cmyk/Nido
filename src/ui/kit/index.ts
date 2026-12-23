/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El kit de componentes de la UI común. Mismos nombres, misma anatomía y
 * mismos estados que el kit de NIDO PC (app/src/kit). Las pantallas se
 * rehacen solo con estas piezas.
 */
export { useKit, kitText, kitColors, fontFace, scrim, space, radius, motion, SPARE, TOUCH } from "./theme";
export type { Kit, KitColors, TypeRole } from "./theme";
export { useReducedMotion, motionMs, motionDistance } from "./useReducedMotion";
export { Button } from "./Button";
export type { ButtonProps, ButtonVariant } from "./Button";
export { IconButton } from "./IconButton";
export { TopBar } from "./TopBar";
export { SegmentedControl } from "./SegmentedControl";
export { Card } from "./Card";
export { ListRow } from "./ListRow";
export { SectionHeader } from "./SectionHeader";
export { TextField } from "./TextField";
export { Switch } from "./Switch";
export { Checkbox } from "./Checkbox";
export { Chip, StatusPill } from "./Chip";
export { Banner } from "./Banner";
export { Dialog } from "./Dialog";
export { Alert, AlertHost, dismissAlerts, resumeAlerts } from "./alert";
export type { DialogAction } from "./Dialog";
export { Sheet } from "./Sheet";
export { Toast } from "./Toast";
export { EmptyState } from "./EmptyState";
export { ProgressBar, Spinner, Skeleton } from "./Progress";
