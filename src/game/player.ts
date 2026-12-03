export type Direction = -1 | 0 | 1;

export function isDirection(value: number): value is Direction {
  return value === -1 || value === 0 || value === 1;
}

export type PlayerSnapshot = {
  userId: string;
  gameId: string;
  x: number;
  y: number;
  score: number;
  direction: Direction;
};

export class Player {
  private x = 0;
  private y = 0;
  private direction: Direction = 0;
  private points = 0;

  constructor(readonly userId: string, readonly gameId: string) {}

  get score(): number {
    return this.points;
  }

  reset(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.direction = 0;
    this.points = 0;
  }

  setDirection(direction: Direction): void {
    this.direction = direction;
  }

  move(speed: number, minX: number, maxX: number): void {
    this.x = Math.max(minX, Math.min(maxX, this.x + this.direction * speed));
  }

  scoreAsteroid(asteroidX: number, collisionDistance: number): void {
    this.points += Math.abs(asteroidX - this.x) < collisionDistance ? -1 : 1;
  }

  getSnapshot(): PlayerSnapshot {
    return {
      userId: this.userId,
      gameId: this.gameId,
      x: this.x,
      y: this.y,
      score: this.score,
      direction: this.direction,
    };
  }
}
