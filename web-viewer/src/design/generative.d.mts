export type BoundaryKind = 'human' | 'device' | 'math';

export interface Boundary<T = number> {
  id: string;
  kind: BoundaryKind;
  value: T;
  unit: string;
  constraints: string[];
  source: string;
  note: string;
}

export interface DesignContext {
  appearance: 'light' | 'dark';
  contrast: 'standard' | 'more';
  reducedMotion: boolean;
  textScale: number;
  inputModality: 'touch' | 'pointer';
  availableWidth: number | null;
}

export interface Trace {
  boundary?: string;
  constraints?: string[];
  source?: string;
  formula?: string;
  inputs?: Record<string, unknown>;
  solverVersion: string;
}

export interface Unresolved {
  status: 'unresolved';
  missing: string[];
  inputs?: Record<string, unknown>;
  solverVersion: string;
}

export interface Resolved<T> {
  status: 'resolved';
  value?: T;
  valuePx?: number;
  achieved?: number;
  required?: number;
  steps?: number;
  trace?: Trace;
  solverVersion?: string;
}

export const SOLVER_VERSION: string;

export const BOUNDARIES: {
  readonly cssInitialFontSizePx: Boundary;
  readonly touchTargetMinPx: Boundary;
  readonly touchTargetEdgeMinPx: Boundary;
  readonly textContrastAA: Boundary;
  readonly textContrastAAA: Boundary;
  readonly nonTextContrast: Boundary;
};

export function resolveDesignContext(input?: Partial<DesignContext>): DesignContext;

export function resolveTextScale(rootFontSizePx: number): Resolved<number> | Unresolved;

export function resolveTargetSize(
  context?: DesignContext,
  options?: { edge?: boolean },
): Resolved<number> | Unresolved;

export interface ResolvedFocusChannel {
  status: 'resolved';
  valuePx: number;
  clipMarginPx: number;
  ringWidthPx: number;
  ringOffsetPx: number;
  trace: Trace;
  solverVersion: string;
}

export function resolveFocusChannel(args: {
  ringWidth?: number | string;
  ringOffset?: number | string;
}): ResolvedFocusChannel | Unresolved;

export function resolveConcentricRadius(
  containerRadiusPx: number,
  insetPx: number,
): Resolved<number> | Unresolved;

export function resolveContrastRequirement(
  role: 'text' | 'nonText' | string,
  context?: DesignContext,
): Resolved<number> | Unresolved;

export function solveForeground(args: {
  background: string;
  seed: string;
  role?: 'text' | 'nonText';
  context?: DesignContext;
}): Resolved<string> | Unresolved;

export interface ResolvedAcquisitionIndex {
  status: 'resolved';
  indexBits: number;
  trace: Trace;
  solverVersion: string;
}

export function resolveAcquisitionIndex(args: {
  distancePx?: number;
  targetWidthPx?: number;
}): ResolvedAcquisitionIndex | Unresolved;

export const SOLVER_CATALOG: Readonly<
  Record<string, Readonly<{ constraints: readonly string[] }>>
>;