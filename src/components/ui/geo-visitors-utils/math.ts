export type Rgb = readonly [number, number, number];
export const cn = (...values: (string | false | null | undefined)[]) => values.filter(Boolean).join(' ');
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const easeOutCubic = (value: number) => 1 - (1 - value) ** 3;
export const smoothstep = (min: number, max: number, value: number) => {
  const t = clamp((value - min) / (max - min), 0, 1);
  return t * t * (3 - 2 * t);
};
export const rgba = (color: Rgb, alpha = 1) => `rgba(${color.join(',')},${alpha})`;
