export type AsteroidSnapshot = { id: string; x: number; y: number };

export class Asteroid {
  private positionY = 0;

  constructor(readonly id: string, readonly x: number) {}

  get y(): number {
    return this.positionY;
  }

  fall(distance: number): void {
    this.positionY += distance;
  }

  getSnapshot(): AsteroidSnapshot {
    return { id: this.id, x: this.x, y: this.y };
  }
}
