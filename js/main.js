/* ============================================================
   Infrastructure: Zero Day — bootstrap / entry point
   ============================================================ */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", () => {
    window.UI.init();

    const seedInput = document.getElementById("seed-input");
    const diffInput = document.getElementById("difficulty-input");

    document.getElementById("btn-new-game").addEventListener("click", () => {
      const seed = (seedInput.value || "").trim() || window.RNG.randomSeed();
      seedInput.value = seed;
      const difficulty = diffInput.value;
      const state = window.ENGINE.newGame(seed, difficulty);
      window.UI.start(state);
    });

    // Enter key starts the game from the seed field
    seedInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") document.getElementById("btn-new-game").click();
    });
  });
})();
