/*
  Shelfmark
  Homepage shelf: a different set of games on every visit.

  Loaded right after the shelf in index.html, so the games are swapped
  before they are first drawn. The games in the HTML are the fallback.
*/

(() => {
  const row = document.querySelector("#home-shelf .shelf-row");

  if (!row) {
    return;
  }

  const SHELF_SIZE = 23;
  const MAX_PER_PLATFORM = 4;

  /* Case height and depth in millimetres, label colours, then
     [title, European release year, case colour]. */
  const PLATFORMS = [
    {
      name: "PlayStation",
      label: "PS",
      size: [125, 10],
      band: "#a9adb0",
      bandInk: "#111",
      games: [
        ["Crash Bandicoot", 1996, "#1d1e20"],
        ["Final Fantasy VII", 1997, "#d9d5c8"],
        ["Metal Gear Solid", 1999, "#1d1e20"],
        ["Tekken 3", 1998, "#5c2230"],
        ["Spyro the Dragon", 1998, "#5b3f86"],
        ["Resident Evil 2", 1998, "#2a2c31"],
        ["Tomb Raider II", 1997, "#6d5433"],
        ["Silent Hill", 1999, "#3b3f3d"],
        ["Gran Turismo", 1998, "#24405f"],
      ],
    },
    {
      name: "PlayStation 2",
      label: "PS2",
      size: [190, 14],
      band: "#3d62c9",
      games: [
        ["Resident Evil 4", 2005, "#16181c"],
        ["Gran Turismo 4", 2005, "#33465e"],
        ["Shadow of the Colossus", 2006, "#8c8570"],
        ["God of War", 2005, "#7c2d22"],
        ["Silent Hill 2", 2001, "#4a4440"],
        ["Metal Gear Solid 3", 2005, "#4c5a3a"],
        ["Ōkami", 2007, "#e6dfcc"],
        ["GTA: San Andreas", 2004, "#26282b"],
        ["Ratchet & Clank", 2002, "#b8641f"],
        ["Devil May Cry", 2001, "#611d23"],
        ["Kingdom Hearts", 2002, "#2b3a78"],
        ["Burnout 3: Takedown", 2004, "#c0761c"],
      ],
    },
    {
      name: "GameCube",
      label: "GC",
      size: [190, 14],
      band: "#7468bd",
      games: [
        ["Metroid Prime", 2003, "#b4551f"],
        ["The Wind Waker", 2003, "#2f6f4d"],
        ["Super Mario Sunshine", 2002, "#c9a11f"],
        ["Luigi's Mansion", 2002, "#2d5b3c"],
        ["Pikmin", 2002, "#5e8a34"],
        ["F-Zero GX", 2003, "#29406f"],
        ["Smash Bros. Melee", 2002, "#8a2a26"],
        ["Mario Kart: Double Dash!!", 2003, "#b03a2c"],
      ],
    },
    {
      name: "Xbox",
      label: "XBOX",
      size: [190, 14],
      band: "#5f9e3a",
      games: [
        ["Halo", 2002, "#35503a"],
        ["Halo 2", 2004, "#3d4f63"],
        ["Fable", 2004, "#7b5a2c"],
        ["Jade Empire", 2005, "#7a2f27"],
      ],
    },
    {
      name: "Xbox 360",
      label: "360",
      size: [190, 14],
      band: "#8dc641",
      bandInk: "#152006",
      games: [
        ["Halo 3", 2007, "#3c4a35"],
        ["Forza Horizon", 2012, "#d86a24"],
        ["Gears of War", 2006, "#6a1f1c"],
        ["Fable II", 2008, "#6b5a86"],
        ["Mass Effect 2", 2010, "#22344c"],
        ["BioShock", 2007, "#2c5557"],
        ["Viva Piñata", 2006, "#c2487c"],
      ],
    },
    {
      name: "Wii",
      label: "WII",
      size: [190, 14],
      band: "#e8ebed",
      bandInk: "#22282b",
      games: [
        ["Super Mario Galaxy", 2007, "#27346b"],
        ["Twilight Princess", 2006, "#5d5334"],
        ["Mario Kart Wii", 2008, "#3b86b5"],
        ["Wii Sports", 2006, "#5c9fc0"],
      ],
    },
    {
      name: "PlayStation 3",
      label: "PS3",
      size: [171, 14],
      band: "#8b93a1",
      bandInk: "#15181c",
      games: [
        ["Uncharted 2", 2009, "#5a7f93"],
        ["The Last of Us", 2013, "#22282a"],
        ["LittleBigPlanet", 2008, "#a5783f"],
        ["Demon's Souls", 2010, "#3c3a3d"],
        ["inFamous", 2009, "#2b4a68"],
        ["Ni no Kuni", 2013, "#3b7350"],
      ],
    },
    {
      name: "Nintendo DS",
      label: "NDS",
      size: [125, 18],
      band: "#b9c0c4",
      bandInk: "#1b1f22",
      games: [
        ["Mario Kart DS", 2005, "#a8322c"],
        ["Animal Crossing", 2006, "#e3e0d4"],
        ["Nintendogs", 2005, "#4f93b8"],
        ["Pokémon HeartGold", 2010, "#b98a2c"],
        ["New Super Mario Bros.", 2006, "#2f6bb0"],
      ],
    },
    {
      name: "Nintendo 3DS",
      label: "3DS",
      size: [125, 14],
      band: "#d8564b",
      games: [
        ["Fire Emblem Awakening", 2013, "#1f2f4d"],
        ["A Link Between Worlds", 2013, "#8f7430"],
        ["Pokémon X", 2013, "#2b5596"],
        ["Luigi's Mansion 2", 2013, "#34623f"],
      ],
    },
    {
      name: "PlayStation 4",
      label: "PS4",
      size: [171, 14],
      band: "#2f86dd",
      games: [
        ["Bloodborne", 2015, "#1c2328"],
        ["Horizon Zero Dawn", 2017, "#94482c"],
        ["God of War", 2018, "#51626c"],
        ["Persona 5", 2017, "#a31f24"],
        ["Spider-Man", 2018, "#8f2430"],
        ["Ghost of Tsushima", 2020, "#2b2b2e"],
      ],
    },
    {
      name: "Switch",
      label: "NSW",
      size: [170, 11],
      band: "#e2453c",
      games: [
        ["Super Mario Odyssey", 2017, "#b2322c"],
        ["Breath of the Wild", 2017, "#3f7c8e"],
        ["Metroid Dread", 2021, "#44506b"],
        ["Splatoon 2", 2017, "#b93c86"],
        ["Mario Kart 8 Deluxe", 2017, "#2f5f9e"],
        ["Animal Crossing: New Horizons", 2020, "#4f9a86"],
        ["Luigi's Mansion 3", 2019, "#4a3a72"],
      ],
    },
  ];

  function shuffle(list) {
    const result = [...list];

    for (let index = result.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));

      [result[index], result[other]] = [result[other], result[index]];
    }

    return result;
  }

  /* Dark lettering on pale cases. */
  function needsDarkInk(color) {
    const [red, green, blue] = [1, 3, 5].map((start) =>
      parseInt(color.slice(start, start + 2), 16),
    );

    return red * 0.299 + green * 0.587 + blue * 0.114 > 170;
  }

  function createSpine({ platform, title, year, color }, index) {
    const spine = document.createElement("li");
    const label = document.createElement("span");
    const name = document.createElement("span");
    const [height, depth] = platform.size;
    const styles = {
      "--i": index,
      "--h": height,
      "--d": depth,
      "--band": platform.band,
      "--body": color,
    };

    if (platform.bandInk) {
      styles["--band-ink"] = platform.bandInk;
    }

    if (needsDarkInk(color)) {
      styles["--ink"] = "#1d1e20";
    }

    Object.entries(styles).forEach(([key, value]) =>
      spine.style.setProperty(key, value),
    );
    spine.className = "spine";
    spine.dataset.title = title;
    spine.dataset.detail = `${platform.name}, ${year}`;
    label.className = "spine-platform";
    label.textContent = platform.label;
    name.className = "spine-title";
    name.textContent = title;
    spine.append(label, name);
    return spine;
  }

  /* Games stay next to others from the same platform, like a real shelf. */
  const chosen = new Set(
    shuffle(
      PLATFORMS.flatMap((platform) =>
        shuffle(platform.games)
          .slice(0, MAX_PER_PLATFORM)
          .map(([title, year, color]) => ({ platform, title, year, color })),
      ),
    ).slice(0, SHELF_SIZE),
  );
  const games = shuffle(PLATFORMS).flatMap((platform) =>
    [...chosen].filter((game) => game.platform === platform),
  );
  const spines = games.map(createSpine);

  spines.at(-1).classList.add("spine-leaning");
  row.replaceChildren(...spines);
})();
