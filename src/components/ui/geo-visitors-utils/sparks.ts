import { rgba, type Rgb } from './math';
export interface SparkOptions { angle: number; spread: number; speed: readonly [number, number]; gravity: number; life: readonly [number, number]; size: readonly [number, number]; jitter: number }
type Particle = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; gravity: number; color: Rgb };
export class Sparks {
  private particles: Particle[] = [];
  get active() { return this.particles.length > 0; }
  add(x: number, y: number, count: number, colors: readonly Rgb[], options: SparkOptions) {
    const between = (range: readonly [number, number]) => range[0] + Math.random() * (range[1] - range[0]);
    for (let i = 0; i < count; i++) {
      const angle = options.angle + (Math.random() - .5) * options.spread;
      const speed = between(options.speed);
      this.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life: between(options.life), size: between(options.size), gravity: options.gravity, color: colors[i % colors.length] });
    }
  }
  step(context: CanvasRenderingContext2D, delta: number) {
    this.particles = this.particles.filter(particle => particle.age < particle.life);
    for (const p of this.particles) {
      p.age += delta; p.vy += p.gravity * delta; p.x += p.vx * delta; p.y += p.vy * delta;
      context.fillStyle = rgba(p.color, Math.max(0, 1 - p.age / p.life));
      context.fillRect(p.x, p.y, p.size, p.size);
    }
    return this.active;
  }
}
