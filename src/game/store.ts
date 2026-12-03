import { Game } from "./game.ts";

export class GameStore {
  private games = new Map<string, Game>();

  createGame(): Game {
    const game = new Game();
    this.games.set(game.id, game);
    return game;
  }

  getGame(gameId: string): Game | undefined {
    return this.games.get(gameId);
  }

  listGames(): Game[] {
    return [...this.games.values()];
  }

  getGameByUserId(userId: string): Game | undefined {
    for (const game of this.games.values()) {
      if (game.getPlayer(userId)) return game;
    }
  }

  deleteGame(gameId: string): boolean {
    return this.games.delete(gameId);
  }
}
