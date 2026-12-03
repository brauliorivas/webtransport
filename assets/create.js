async function createGame({ name, protocol }) {
  try {
    const response = await fetch("/new-game", {
      method: "POST",
      body: JSON.stringify({
        name,
        protocol,
      }),
    });
    if (!response.ok) throw new Error("error creating a new game");

    const { gameId } = await response.json();
    return gameId;
  } catch (error) {
    console.error(error);
  }
}

document.getElementById("create-form").addEventListener(
  "submit",
  async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const gameId = await createGame({
      name: form.get("name"),
      protocol: form.get("protocol"),
    });
    localStorage.setItem(gameId, form.get("protocol"));
    if (gameId) location.assign(`/game/${encodeURIComponent(gameId)}`);
  },
);
