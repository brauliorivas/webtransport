import { Asteroid, type AsteroidSnapshot } from "./asteroid.ts";
import { type Direction, Player, type PlayerSnapshot } from "./player.ts";

export const TICK_MS = 50;
export const ARENA = { width: 300, height: 600 } as const;

const MATCH_TICKS = 45_000 / TICK_MS;
const SHIP_Y = 520;
const SHIP_MARGIN = 20;
const SHIP_SPEED = 12;
const ASTEROID_SPEED = 14;
const COLLISION_DISTANCE = 34;
const SPAWN_EVERY = 1000 / TICK_MS;
const ASTEROID_POSITIONS = [150, 65, 235, 110, 190];

export type GameStatus = "waiting" | "playing" | "finished";

export type Snapshot = {
  id: string;
  status: GameStatus;
  tick: number;
  players: PlayerSnapshot[];
  asteroids: AsteroidSnapshot[];
};

export type GameResult = {
  gameId: string;
  winnerId: string | null;
  scores: { userId: string; score: number }[];
};

export class Game {
  readonly id = crypto.randomUUID();
  private players = new Map<string, Player>();
  private asteroids: Asteroid[] = [];
  private tickNumber = 0;
  private matchStatus: GameStatus = "waiting";

  get status(): GameStatus {
    return this.matchStatus;
  }

  createPlayer(userId: string): Player {
    if (this.players.has(userId)) {
      throw new Error(`Player already exists: ${userId}`);
    }

    const player = new Player(userId, this.id);
    if (this.status === "playing") player.reset(ARENA.width / 2, SHIP_Y);
    this.players.set(userId, player);
    return player;
  }

  getPlayer(userId: string): Player | undefined {
    return this.players.get(userId);
  }

  deletePlayer(userId: string): boolean {
    return this.players.delete(userId);
  }

  setDirection(userId: string, direction: Direction): void {
    const player = this.getPlayer(userId);
    if (!player) throw new Error(`Player not found: ${userId}`);
    player.setDirection(direction);
  }

  start(): Snapshot {
    if (this.status !== "waiting" || this.players.size === 0) {
      throw new Error("Only a waiting game with players can start");
    }

    for (const player of this.players.values()) {
      player.reset(ARENA.width / 2, SHIP_Y);
    }

    this.matchStatus = "playing";
    return this.getSnapshot();
  }

  tick(): Snapshot {
    if (this.status !== "playing") return this.getSnapshot();

    if (this.tickNumber % SPAWN_EVERY === 0) {
      const index = this.tickNumber / SPAWN_EVERY;
      const x = ASTEROID_POSITIONS[index % ASTEROID_POSITIONS.length];
      this.asteroids.push(new Asteroid(String(index), x));
    }

    for (const asteroid of this.asteroids) asteroid.fall(ASTEROID_SPEED);
    const crossings = this.asteroids.filter((asteroid) =>
      asteroid.y >= SHIP_Y && asteroid.y - ASTEROID_SPEED < SHIP_Y
    );

    for (const player of this.players.values()) {
      player.move(SHIP_SPEED, SHIP_MARGIN, ARENA.width - SHIP_MARGIN);
      for (const asteroid of crossings) {
        player.scoreAsteroid(asteroid.x, COLLISION_DISTANCE);
      }
    }

    this.asteroids = this.asteroids.filter((asteroid) =>
      asteroid.y <= ARENA.height
    );
    this.tickNumber++;
    if (this.tickNumber >= MATCH_TICKS || this.players.size === 0) {
      this.matchStatus = "finished";
    }

    return this.getSnapshot();
  }

  getSnapshot(): Snapshot {
    return {
      id: this.id,
      status: this.status,
      tick: this.tickNumber,
      players: [...this.players.values()].map((player) => player.getSnapshot()),
      asteroids: this.asteroids.map((asteroid) => asteroid.getSnapshot()),
    };
  }

  getResult(): GameResult {
    if (this.status !== "finished") {
      throw new Error(`Game is still active: ${this.id}`);
    }

    const scores = [...this.players.values()]
      .map(({ userId, score }) => ({ userId, score }))
      .sort((a, b) => b.score - a.score);
    const [first, second] = scores;
    const winnerId = first && first.score !== second?.score
      ? first.userId
      : null;
    return { gameId: this.id, winnerId, scores };
  }
}
