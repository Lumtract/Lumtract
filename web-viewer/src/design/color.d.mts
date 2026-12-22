export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function srgbToLinear(channel8: number): number;
export function parseHex(hex: string): Rgb;
export function toHex(r: number, g: number, b: number): string;
export function relativeLuminance(hex: string): number;
export function lstar(hex: string): number;
export function contrastRatio(fg: string, bg: string): number;
export function composite(fg: string, bg: string, alpha: number): string;
export function deltaL(a: string, b: string): number;
export function parseCssVars(css: string, selector?: string): Record<string, string>;
export function numOf(cssValue: string): number;