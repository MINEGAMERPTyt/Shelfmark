/*
  Shelfmark
  Homepage shelf
*/

(() => {
  const shelf = document.getElementById("home-shelf");
  const label = document.getElementById("home-shelf-label");
  const row = shelf?.querySelector(".shelf-row");

  if (!shelf || !label || !row) {
    return;
  }

  const title = label.querySelector("strong");
  const detail = label.querySelector("span");
  const spines = [...row.children];
  let current = null;

  function placeLabel() {
    if (!current) {
      return;
    }

    const spine = current.getBoundingClientRect();
    const board = shelf.getBoundingClientRect();
    const center = spine.left + spine.width / 2 - board.left;
    const x = Math.min(
      Math.max(16, center - label.offsetWidth / 2),
      board.width - label.offsetWidth - 16,
    );

    label.style.setProperty("--label-x", `${Math.round(x)}px`);
  }

  function select(spine) {
    if (!spine || spine === current) {
      return;
    }

    current?.classList.remove("is-raised");
    current = spine;
    current.classList.add("is-raised");
    title.textContent = spine.dataset.title;
    detail.textContent = spine.dataset.detail;
    placeLabel();
  }

  row.addEventListener("pointerover", (event) => {
    if (event.pointerType === "mouse") {
      select(event.target.closest(".spine"));
    }
  });
  row.addEventListener("click", (event) => select(event.target.closest(".spine")));
  row.addEventListener("scroll", placeLabel, { passive: true });
  window.addEventListener("resize", placeLabel);
  document.fonts?.ready.then(placeLabel);

  select(spines[0]);

  /* The disc rolls slightly as its record scrolls past. */
  const record = document.getElementById("home-record");
  const disc = record?.querySelector(".record-disc");
  let queued = false;

  function turnDisc() {
    queued = false;

    if (window.ShelfmarkSettings?.getEffectiveMotion?.() !== "full") {
      return;
    }

    const rect = record.getBoundingClientRect();

    if (rect.bottom > 0 && rect.top < window.innerHeight) {
      const progress = (window.innerHeight - rect.top) / (window.innerHeight + rect.height);
      disc.style.setProperty("--disc-turn", String(Math.round((progress - 0.5) * 900) / 10));
    }
  }

  if (disc) {
    window.addEventListener(
      "scroll",
      () => {
        if (!queued) {
          queued = true;
          requestAnimationFrame(turnDisc);
        }
      },
      { passive: true },
    );
  }
})();
