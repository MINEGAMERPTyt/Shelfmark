(() => {
  /* ========================================
     Shelfmark
     Shared Physical 3D Viewer
  ======================================== */

  const formatLibrary = window.ShelfmarkFormats;
  const rendererLibrary = window.ShelfmarkCaseRenderer;
  const appSettings = window.ShelfmarkSettings;

  if (!formatLibrary || !rendererLibrary) {
    throw new Error(
      "The 3D viewer needs js/formats.js and js/case-renderer.js to load before case-viewer.js.",
    );
  }

  /* Tilt (x) and turn (y) in degrees. Turning right brings the spine round. */
  const HOME = {
    case: { x: -8, y: 28 },
    media: { x: -10, y: -24 },
  };
  const SIDES = {
    front: { x: 0, y: 0 },
    side: { x: 0, y: 90 },
    back: { x: 0, y: 180 },
  };

  const MAX_TILT = 85;
  const MIN_ZOOM = 0.7;
  const MAX_ZOOM = 4;
  const OBJECT_GAP_MM = 30;
  const TURN_SPEED = 0.42;
  const TAP_DISTANCE = 8;
  const DOUBLE_TAP_TIME = 320;

  /* How quickly the picture follows, in milliseconds. */
  const FOLLOW_TIME = 85;
  const DRAG_FOLLOW_TIME = 35;
  const GLIDE_TIME = 260;
  const MAX_GLIDE_SPEED = 0.35;

  const VIEWER_MODES = ["case", "both", "media"];
  const VIEWER_LAST_OBJECT_KEY = "shelfmark.viewer.lastObject";

  const CASE_COLOR = "#4b5a55";
  /*
    How each kind of case is made, in millimetres. The margins are the
    plastic left showing around the printed insert.
  */
  const KEEP_CASE = {
    radius: 1.3,
    corner: 4,
    gap: 0.7,
    marginX: 3,
    marginY: 3.2,
    wraps: true,
    notch: { depth: 1.7, height: 24 },
  };
  const CASE_STYLES = {
    dvd: KEEP_CASE,
    gamecube: KEEP_CASE,
    "blu-ray": { ...KEEP_CASE, corner: 6, marginX: 3.4 },
    psp: { ...KEEP_CASE, corner: 5, marginX: 2.8 },
    vita: { ...KEEP_CASE, corner: 6 },
    ds: { ...KEEP_CASE, corner: 3 },
    "3ds": { ...KEEP_CASE, corner: 4 },
    switch: { ...KEEP_CASE, corner: 5, radius: 1.1, marginX: 2.6, marginY: 2.8 },
    ps1: {
      radius: 0.45,
      corner: 0.8,
      gap: 0.6,
      marginX: 1.8,
      marginY: 1.6,
      wraps: false,
      notch: null,
    },
    carton: {
      radius: 0.4,
      corner: 0.6,
      gap: 0,
      marginX: 0.4,
      marginY: 0.4,
      wraps: true,
      notch: null,
    },
  };

  /* These were sold in cardboard boxes, so a custom size means a box. */
  const CARTON_PLATFORMS = /game boy|super nintendo|nintendo 64|nintendo entertainment|^pc$/i;

  /* The plastic itself, which is often not the platform's own colour. */
  const PLASTIC_COLORS = [
    [/playstation 2|gamecube/i, "#2b2e32"],
    [/playstation 3|psp|portable/i, "#b3bcc0"],
    [/playstation 4/i, "#1d5cc0"],
    [/playstation 5/i, "#2c73da"],
    [/vita/i, "#2b72d2"],
    [/playstation/i, "#aab3b6"],
    [/xbox 360/i, "#79b23a"],
    [/xbox/i, "#3a8f3c"],
    [/wii u/i, "#3ea7d2"],
    [/wii|3ds/i, "#e2e6e7"],
    [/switch|nintendo ds/i, "#bcc5c8"],
  ];
  const PLASTIC_COLOR = "#2b2e32";

  const DISC_COLOR = "#c9cfd0";
  const MEDIA_COLOR = "#54595c";
  const MEDIA_COLORS = {
    umd: "#d4d6d3",
    nes: "#8d8f90",
    "snes-pal": "#a5a6a8",
    "snes-us": "#a5a6a8",
    n64: "#7b7e81",
    "game-boy": "#8b8d8e",
    "game-boy-color": "#4c4f55",
    gba: "#5a5d63",
    "ds-card": "#565a60",
    "3ds-card": "#c7c9c9",
    "switch-card": "#50545a",
    "vita-card": "#4b515a",
  };
  const MEDIA_TAB_LABELS = {
    disc: "Disc",
    umd: "UMD",
    "ds-card": "Game card",
    "3ds-card": "Game card",
    "switch-card": "Game card",
    "vita-card": "Game card",
  };

  const MEDIA_SILHOUETTES = {
    umd: "/assets/images/viewer/umd-silhouette.png",
    nes: "/assets/images/viewer/nes-silhouette.png",
    "snes-pal": "/assets/images/viewer/snes-pal-silhouette.png",
    "snes-us": "/assets/images/viewer/snes-ntsc-silhouette.png",
    n64: "/assets/images/viewer/n64-silhouette.png",
    "game-boy": "/assets/images/viewer/gb-silhouette.png",
    "game-boy-color": "/assets/images/viewer/gbc-silhouette.png",
    gba: "/assets/images/viewer/gba-silhouette.png",
    "ds-card": "/assets/images/viewer/ds-silhouette.png",
    "3ds-card": "/assets/images/viewer/3ds-silhouette.png",
    "switch-card": "/assets/images/viewer/switch-silhouette.png",
    "vita-card": "/assets/images/viewer/psvita-silhouette.png",
  };

  let modal = null;
  let stage = null;
  let canvas = null;
  let renderer = null;
  let flatElement = null;
  let hintElement = null;
  let resetButton = null;
  let modesElement = null;
  let titleElement = null;
  let subtitleElement = null;
  let dimensionsElement = null;
  let statusElement = null;

  let activeRecord = null;
  let activeTrigger = null;
  let activeCaseDimensions = null;
  let activeMediaDimensions = null;
  let activeSceneId = 0;

  let mode = "both";
  let view = { zoom: 1, x: 0, y: 0 };
  let rotations = { case: { ...HOME.case }, media: { ...HOME.media } };
  let layout = { case: { x: 0, size: 0 }, media: { x: 0, size: 0 } };
  let shown = null;
  let stageWidth = 0;
  let stageHeight = 0;
  let contentWidth = 0;
  let contentHeight = 0;
  let frame = null;
  let lastFrameTime = 0;

  const pointers = new Map();
  let grabbed = "case";
  let dragging = false;
  let moving = false;
  let pinch = null;
  let velocityX = 0;
  let velocityY = 0;
  let lastMoveTime = 0;
  let lastTapTime = 0;
  let travelled = 0;

  const outlineCache = new Map();

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function storeLastMode(value) {
    try {
      localStorage.setItem(VIEWER_LAST_OBJECT_KEY, value);
    } catch {
      // Optional local preference only.
    }
  }

  function getInitialMode() {
    let preference = appSettings?.get?.("viewerDefault") || "last";

    if (preference === "last") {
      try {
        preference = localStorage.getItem(VIEWER_LAST_OBJECT_KEY);
      } catch {
        // Fall through to showing both.
      }
    }

    return VIEWER_MODES.includes(preference) ? preference : "both";
  }

  function normalizeAngle(value) {
    let angle = value % 360;

    if (angle > 180) {
      angle -= 360;
    } else if (angle < -180) {
      angle += 360;
    }

    return angle;
  }

  function normalizeRecord(record) {
    if (!record?.game) {
      return null;
    }

    if (record.item) {
      return {
        item: record.item,
        game: record.game,
        images: Array.isArray(record.images) ? record.images : [],
      };
    }

    return {
      item: {
        title: record.title,
        condition: record.condition,
        completeness: record.completeness,
        region: record.region,
        country: record.country,
      },
      game: record.game,
      images: Array.isArray(record.images) ? record.images : [],
    };
  }

  function getImage(images, type) {
    return (
      images?.find(
        (image) => image.image_type === type && image.signedUrl,
      ) || null
    );
  }

  function getMediaImage(images, mediaType) {
    if (mediaType === "cartridge") {
      return getImage(images, "cartridge");
    }

    if (mediaType === "disc") {
      return [...(images || [])]
        .filter(
          (image) => image.image_type === "disc" && image.signedUrl,
        )
        .sort((a, b) => {
          const discA = Number(a.disc_number) || 999;
          const discB = Number(b.disc_number) || 999;

          if (discA !== discB) {
            return discA - discB;
          }

          return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
        })[0] || null;
    }

    return null;
  }

  function getCaseDimensions(game) {
    const caseFormat =
      formatLibrary.normalizeCaseFormat(game?.case_format) || "";

    if (!caseFormat) {
      return null;
    }

    if (caseFormat === "custom") {
      const customWidth = Number(game?.custom_case_width);
      const customHeight = Number(game?.custom_case_height);

      const ratio = formatLibrary.getCaseRatio({
        caseFormat,
        role: "cover",
        customWidth,
        customHeight,
      });

      const virtualHeight = 190;
      const virtualWidth = virtualHeight * ratio;
      const virtualDepth = virtualHeight * (14 / 190);

      const ratioLabel =
        Number.isFinite(customWidth) &&
        Number.isFinite(customHeight) &&
        customWidth > 0 &&
        customHeight > 0
          ? `${Number(customWidth.toFixed(2))} × ${Number(customHeight.toFixed(2))}`
          : `${ratio.toFixed(2)} : 1`;

      return {
        caseFormat,
        label: "Custom case",
        width: virtualWidth,
        height: virtualHeight,
        depth: virtualDepth,
        dimensionLabel: `Custom proportions · ${ratioLabel}`,
        isPhysicalMeasurement: false,
      };
    }

    const definition = formatLibrary.CASE_FORMATS?.[caseFormat];

    if (!definition) {
      return null;
    }

    const width = Number(definition.coverWidthMm);
    const height = Number(definition.coverHeightMm);
    let depth = Number(definition.spineWidthMm);

    if (
      (!Number.isFinite(depth) || depth <= 0) &&
      Number.isFinite(Number(definition.side)) &&
      Number.isFinite(height) &&
      height > 0
    ) {
      depth = Number(definition.side) * height;
    }

    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    ) {
      return null;
    }

    if (!Number.isFinite(depth) || depth <= 0) {
      depth = height * (14 / 190);
    }

    return {
      caseFormat,
      label: definition.label || "Game case",
      width,
      height,
      depth,
      dimensionLabel: `${Math.round(width)} × ${Math.round(height)} × ${Math.round(depth)} mm`,
      isPhysicalMeasurement: true,
    };
  }

  function getMediaDepthMm(definition, mediaType) {
    if (mediaType === "disc") {
      return definition?.shape === "umd" ? 4.2 : 1.2;
    }

    const depthByShape = {
      nes: 17,
      "snes-pal": 17,
      "snes-us": 17,
      n64: 20,
      "game-boy": 7.5,
      "game-boy-color": 7.5,
      gba: 4.8,
      "ds-card": 3.8,
      "3ds-card": 3.8,
      "switch-card": 3.4,
      "vita-card": 3.4,
      rounded: 6,
    };

    return depthByShape[definition?.shape] || 6;
  }

  function getMediaDimensions(item, game) {
    const mediaType = game?.media_type || "";

    if (mediaType !== "disc" && mediaType !== "cartridge") {
      return null;
    }

    const definition = formatLibrary.getMediaDefinition({
      mediaFormat: game?.media_format || "",
      platform: game?.platform || "",
      mediaType,
      region: item?.region || "",
    });

    if (!definition) {
      return null;
    }

    let width = Number(definition.widthMm);
    let height = Number(definition.heightMm);

    if (!Number.isFinite(width) || width <= 0) {
      width = mediaType === "disc" ? 120 : 70;
    }

    if (!Number.isFinite(height) || height <= 0) {
      height = mediaType === "disc" ? 120 : width / (Number(definition.ratio) || 0.78);
    }

    return {
      mediaType,
      definition,
      label: definition.shortLabel || definition.label || (mediaType === "disc" ? "Disc" : "Cartridge"),
      width,
      height,
      depth: getMediaDepthMm(definition, mediaType),
      dimensionLabel:
        Math.abs(width - height) < 0.01
          ? `${Math.round(width)} mm`
          : `${Number(width.toFixed(1))} × ${Number(height.toFixed(1))} mm`,
    };
  }

  /* ========================================
     Pictures
  ======================================== */

  function loadImageFromSource(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Could not load an image for the 3D viewer."));
      image.src = source;
    });
  }

  function getOpaqueBounds({ data, width, height }) {
    let left = width;
    let top = height;
    let right = -1;
    let bottom = -1;

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (data[(y * width + x) * 4 + 3] <= 8) {
          continue;
        }

        if (x < left) left = x;
        if (y < top) top = y;
        if (x > right) right = x;
        if (y > bottom) bottom = y;
      }
    }

    return right < left || bottom < top
      ? null
      : { left, top, width: right - left + 1, height: bottom - top + 1 };
  }

  /* Media photos are cropped to a shape, so drop the empty space around it. */
  function trimPicture(image) {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);

    const bounds = getOpaqueBounds(context.getImageData(0, 0, canvas.width, canvas.height));

    if (!bounds) {
      return image;
    }

    const trimmed = document.createElement("canvas");
    trimmed.width = bounds.width;
    trimmed.height = bounds.height;
    trimmed.getContext("2d").drawImage(canvas, -bounds.left, -bounds.top);
    return trimmed;
  }

  async function loadPicture(url, trim) {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Image request failed with status ${response.status}`);
    }

    const objectUrl = URL.createObjectURL(await response.blob());

    try {
      const image = await loadImageFromSource(objectUrl);
      return trim ? trimPicture(image) : image;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  function getOutline(shape) {
    if (!MEDIA_SILHOUETTES[shape]) {
      return Promise.resolve(null);
    }

    if (!outlineCache.has(shape)) {
      outlineCache.set(
        shape,
        loadImageFromSource(MEDIA_SILHOUETTES[shape])
          .then((image) => rendererLibrary.traceOutline(image))
          .catch((error) => {
            console.warn("Shelfmark: Could not read a media outline.", error);
            outlineCache.delete(shape);
            return null;
          }),
      );
    }

    return outlineCache.get(shape);
  }

  /* ========================================
     Colours and faces without a photo
  ======================================== */

  function toRgb(color, fallback) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.fillStyle = fallback;
    context.fillStyle = color || fallback;
    context.fillRect(0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => value / 255);
  }

  function shadeColor(color, amount) {
    return color.map((value) => value * amount);
  }

  function createFaceCanvas(width, height) {
    const canvas = document.createElement("canvas");
    const scale = 1024 / Math.max(width, height);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    return canvas;
  }

  function drawPlaceholder(dimensions, color, title, note, middle = 0.5) {
    const canvas = createFaceCanvas(dimensions.width, dimensions.height);
    const context = canvas.getContext("2d");
    const isLight = color[0] * 0.3 + color[1] * 0.59 + color[2] * 0.11 > 0.55;
    const family = getComputedStyle(document.body).fontFamily;
    const maxWidth = canvas.width * 0.72;
    const size = Math.round(
      Math.min(canvas.width, canvas.height) * (middle === 0.5 ? 0.1 : 0.07),
    );
    const lines = [];

    context.font = `700 ${size}px ${family}`;

    title.split(/\s+/).forEach((word) => {
      const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;

      if (lines.length && context.measureText(joined).width <= maxWidth) {
        lines[lines.length - 1] = joined;
      } else {
        lines.push(word);
      }
    });

    if (lines.length > 3) {
      lines.length = 3;
      lines[2] += "…";
    }

    context.fillStyle = isLight ? "#17201d" : "#ffffff";
    context.textAlign = "center";
    context.textBaseline = "middle";

    const start = canvas.height * middle - (lines.length * size * 1.15) / 2;

    lines.forEach((line, index) => {
      context.fillText(line, canvas.width / 2, start + index * size * 1.15, canvas.width * 0.8);
    });

    context.font = `500 ${Math.round(size * 0.58)}px ${family}`;
    context.globalAlpha = 0.8;
    context.fillText(
      note,
      canvas.width / 2,
      start + lines.length * size * 1.15 + size * 0.2,
      canvas.width * 0.8,
    );

    return canvas;
  }

  function drawSpine({ depth, height }, color, title) {
    const canvas = createFaceCanvas(depth, height);
    const context = canvas.getContext("2d");
    const isLight = color[0] * 0.3 + color[1] * 0.59 + color[2] * 0.11 > 0.55;

    context.translate(canvas.width / 2, canvas.height * 0.08);
    context.rotate(Math.PI / 2);
    context.fillStyle = isLight ? "#17201d" : "#ffffff";
    context.font = `700 ${Math.round(canvas.width * 0.5)}px ${getComputedStyle(document.body).fontFamily}`;
    context.textBaseline = "middle";
    context.fillText(title, 0, 0, canvas.height * 0.84);
    return canvas;
  }

  /* Backs are never photographed, so draw what the real thing has there. */
  function drawMediaBack(dimensions) {
    const { shape } = dimensions.definition;
    const canvas = createFaceCanvas(dimensions.width, dimensions.height);
    const context = canvas.getContext("2d");
    const { width, height } = canvas;

    if (shape === "umd") {
      const silver = context.createLinearGradient(0, 0, width, height);
      silver.addColorStop(0, "#aeb6bb");
      silver.addColorStop(0.45, "#f1f4f5");
      silver.addColorStop(0.6, "#c9c2d6");
      silver.addColorStop(1, "#9fb3b5");

      context.fillStyle = silver;
      context.beginPath();
      context.roundRect?.(width * 0.4, height * 0.62, width * 0.2, height * 0.27, width * 0.03);
      context.fill();
      context.beginPath();
      context.arc(width / 2, height / 2, width * 0.15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#5d6264";
      context.beginPath();
      context.arc(width / 2, height / 2, width * 0.085, 0, Math.PI * 2);
      context.fill();
      return canvas;
    }

    if (["ds-card", "3ds-card", "switch-card", "vita-card"].includes(shape)) {
      const pins = 9;
      const area = width * 0.72;
      const step = area / pins;

      context.fillStyle = "#d3ab52";

      for (let pin = 0; pin < pins; pin += 1) {
        context.fillRect(
          (width - area) / 2 + pin * step + step * 0.14,
          height * 0.8,
          step * 0.72,
          height * 0.13,
        );
      }

      return canvas;
    }

    return null;
  }

  /* ========================================
     Building the scene
  ======================================== */

  /* The average colour along the edge of a picture. */
  function getEdgeColor(picture) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const width = picture.naturalWidth || picture.width;
    const height = picture.naturalHeight || picture.height;
    const strip = Math.max(1, Math.round(width * 0.04));
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, width - strip, 0, strip, height, 0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => value / 255);
  }

  async function preparePicture(name, part, url, trim, sceneId, onReady) {
    if (!url) {
      return;
    }

    try {
      const picture = await loadPicture(url, trim);

      if (sceneId === activeSceneId && renderer) {
        renderer.setPicture(name, part, picture);
        onReady?.(picture);
        requestRender();
      }
    } catch (error) {
      console.warn("Shelfmark: Could not show a photo in the 3D viewer.", error);
    }
  }

  function buildCase({ item, game, images }, sceneId) {
    const color = toRgb(window.ShelfmarkUI?.platformColor(game.platform), CASE_COLOR);
    const title = item.title || "Untitled";
    const { caseFormat, width, height, depth } = activeCaseDimensions;
    const isCarton = caseFormat === "custom" && CARTON_PLATFORMS.test(game.platform || "");
    const style = isCarton ? CASE_STYLES.carton : CASE_STYLES[caseFormat] || KEEP_CASE;
    const plastic = toRgb(
      PLASTIC_COLORS.find(([pattern]) => pattern.test(game.platform || ""))?.[1],
      PLASTIC_COLOR,
    );
    const shell = isCarton ? color : plastic;
    const sleeve = isCarton ? { gloss: 0.06, sheen: 0 } : { gloss: 0.16, sheen: 0.8 };

    renderer.setObject(
      "case",
      {
        width,
        height,
        depth,
        style,
      },
      {
        front: { color, ...sleeve },
        back: { color, ...sleeve },
        spine: { color, ...sleeve },
        edge: { color: shell, gloss: isCarton ? 0.04 : 0.4, sheen: isCarton ? 0 : 1 },
        seam: { color: shadeColor(shell, 0.42), gloss: 0 },
        line: { color: shadeColor(shell, isCarton ? 1 : 0.6), gloss: 0 },
      },
    );

    [
      ["front", "front", "No front photo"],
      ["back", "back", "No back photo"],
      ["spine", "side", ""],
    ].forEach(([part, type, note]) => {
      const url = getImage(images, type)?.signedUrl;

      if (url) {
        /* Boxes are printed all round, so carry the cover's colour over. */
        const onReady =
          isCarton && part === "front"
            ? (picture) => {
                const printed = getEdgeColor(picture);
                renderer.setColor("case", "edge", printed);
                renderer.setColor("case", "line", printed);
                renderer.setColor("case", "seam", shadeColor(printed, 0.5));
              }
            : null;

        preparePicture("case", part, url, false, sceneId, onReady);
      } else if (note) {
        renderer.setPicture(
          "case",
          part,
          drawPlaceholder(activeCaseDimensions, color, title, note),
        );
      } else {
        renderer.setPicture("case", part, drawSpine(activeCaseDimensions, color, title));
      }
    });
  }

  async function buildMedia({ item, game, images }, sceneId) {
    const dimensions = activeMediaDimensions;
    const { definition, width, height, depth } = dimensions;
    const isDisc = definition.shape === "disc";
    const traced = isDisc ? null : await getOutline(definition.shape);

    if (sceneId !== activeSceneId || !renderer) {
      return;
    }

    const color = toRgb(isDisc ? DISC_COLOR : MEDIA_COLORS[definition.shape], MEDIA_COLOR);
    const holeRadius = (width / 2) * (Number(definition.holeRatio) || 0);
    let outline = rendererLibrary.rectangleOutline(width, height, Math.min(width, height) * 0.05);

    if (isDisc) {
      outline = rendererLibrary.circleOutline(width / 2);
    } else if (traced) {
      outline = traced.map(([x, y]) => [x * width, y * height]);
    }

    renderer.setObject(
      "media",
      {
        outline,
        hole: isDisc && holeRadius > 0 ? rendererLibrary.circleOutline(holeRadius) : null,
        width,
        height,
        depth,
      },
      {
        front: { color, gloss: isDisc ? 0.24 : 0.1 },
        back: { color, gloss: isDisc ? 0.5 : 0.1, mirror: isDisc },
        edge: { color: shadeColor(color, 0.9), gloss: isDisc ? 0.4 : 0.1 },
      },
    );

    const url = getMediaImage(images, game.media_type)?.signedUrl;
    const back = isDisc ? null : drawMediaBack(dimensions);

    if (back) {
      renderer.setPicture("media", "back", back);
    }

    if (url) {
      preparePicture("media", "front", url, true, sceneId);
    } else {
      renderer.setPicture(
        "media",
        "front",
        /* On a disc the text sits above the hole. */
        drawPlaceholder(
          dimensions,
          color,
          item.title || "Untitled",
          "No photo",
          isDisc ? 0.24 : 0.5,
        ),
      );
    }

    requestRender();
  }

  function buildScene() {
    if (!renderer || !activeRecord) {
      return;
    }

    activeSceneId += 1;
    renderer.clear();

    if (activeCaseDimensions) {
      buildCase(activeRecord, activeSceneId);
    }

    if (activeMediaDimensions) {
      buildMedia(activeRecord, activeSceneId).catch((error) => {
        console.error("Shelfmark: Could not build the media in the 3D viewer.", error);
      });
    }
  }

  function startRenderer() {
    renderer = rendererLibrary.create(canvas);
    modal.classList.toggle("is-flat", !renderer);
  }

  /* Without WebGL the photos are still worth seeing. */
  function showFlatPictures({ game, images }) {
    flatElement.replaceChildren();

    const pictures = [
      ["Front", getImage(images, "front")],
      ["Back", getImage(images, "back")],
      [activeMediaDimensions?.label || "Media", getMediaImage(images, game.media_type)],
    ].filter(([, picture]) => picture?.signedUrl);

    const note = document.createElement("p");
    note.textContent = pictures.length
      ? "This browser can't show 3D, so here are the photos instead."
      : "This browser can't show 3D, and this game has no photos yet.";
    flatElement.appendChild(note);

    pictures.forEach(([label, picture]) => {
      const image = document.createElement("img");
      image.src = picture.signedUrl;
      image.alt = label;
      flatElement.appendChild(image);
    });
  }

  /* ========================================
     Dialog
  ======================================== */

  function createModal() {
    if (modal) {
      return;
    }

    modal = document.createElement("div");
    modal.className = "case-viewer-modal";
    modal.id = "case-viewer-modal";
    modal.hidden = true;

    modal.innerHTML = `
      <section
        class="case-viewer-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="case-viewer-title"
        aria-describedby="case-viewer-subtitle"
      >
        <header class="case-viewer-header">
          <div class="case-viewer-heading">
            <h2 id="case-viewer-title">Physical copy</h2>
            <p id="case-viewer-subtitle"></p>
          </div>

          <button type="button" class="case-viewer-close" aria-label="Close 3D viewer" title="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12"></path>
              <path d="M18 6L6 18"></path>
            </svg>
          </button>
        </header>

        <div class="case-viewer-stage-area">
          <div
            class="case-viewer-stage"
            tabindex="0"
            role="group"
            aria-label="3D view. Use the arrow keys to turn, plus and minus to zoom, and 0 to reset."
          >
            <canvas class="case-viewer-canvas" aria-hidden="true"></canvas>
            <div class="case-viewer-flat"></div>
            <p class="case-viewer-hint" aria-hidden="true"></p>
          </div>

          <div class="case-viewer-zoom" role="group" aria-label="Zoom">
            <button type="button" data-case-control="zoom-in" aria-label="Zoom in" title="Zoom in">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12"></path><path d="M6 12h12"></path></svg>
            </button>
            <button type="button" data-case-control="zoom-out" aria-label="Zoom out" title="Zoom out">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"></path></svg>
            </button>
          </div>

          <button type="button" class="case-viewer-reset" data-case-control="reset">Reset view</button>
        </div>

        <div class="case-viewer-toolbar">
          <div class="case-viewer-segments" role="group" aria-label="Show" data-viewer-modes>
            <button type="button" data-viewer-mode="case">Case</button>
            <button type="button" data-viewer-mode="both">Both</button>
            <button type="button" data-viewer-mode="media">Media</button>
          </div>

          <div class="case-viewer-turn" role="group" aria-label="Turn">
            <button type="button" class="case-viewer-turn-step" data-case-control="left" aria-label="Turn left" title="Turn left">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.2-5.1"></path><path d="M5 4.5v4h4"></path></svg>
            </button>

            <div class="case-viewer-segments">
              <button type="button" data-viewer-side="front">Front</button>
              <button type="button" data-viewer-side="side">Spine</button>
              <button type="button" data-viewer-side="back">Back</button>
            </div>

            <button type="button" class="case-viewer-turn-step" data-case-control="right" aria-label="Turn right" title="Turn right">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.2-5.1"></path><path d="M19 4.5v4h-4"></path></svg>
            </button>
          </div>
        </div>

        <footer class="case-viewer-footer" id="case-viewer-dimensions"></footer>
        <p class="visually-hidden" aria-live="polite" data-viewer-status></p>
      </section>
    `;

    document.body.appendChild(modal);

    stage = modal.querySelector(".case-viewer-stage");
    canvas = modal.querySelector(".case-viewer-canvas");
    flatElement = modal.querySelector(".case-viewer-flat");
    hintElement = modal.querySelector(".case-viewer-hint");
    resetButton = modal.querySelector(".case-viewer-reset");
    modesElement = modal.querySelector("[data-viewer-modes]");
    titleElement = modal.querySelector("#case-viewer-title");
    subtitleElement = modal.querySelector("#case-viewer-subtitle");
    dimensionsElement = modal.querySelector("#case-viewer-dimensions");
    statusElement = modal.querySelector("[data-viewer-status]");

    startRenderer();

    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      stopRendering();
      renderer = null;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      startRenderer();
      buildScene();
      updateLayout();
    });

    modal.querySelector(".case-viewer-close").addEventListener("click", close);
    modal.addEventListener("click", (event) => {
      if (event.target === modal) {
        close();
      }
    });

    modal.querySelectorAll("[data-viewer-mode]").forEach((button) => {
      button.addEventListener("click", () => setMode(button.dataset.viewerMode));
    });
    modal.querySelectorAll("[data-viewer-side]").forEach((button) => {
      button.addEventListener("click", () => showSide(button.dataset.viewerSide));
    });
    modal.querySelectorAll("[data-case-control]").forEach((button) => {
      button.addEventListener("click", () => applyControl(button.dataset.caseControl));
    });

    stage.addEventListener("pointerdown", startDragging);
    stage.addEventListener("pointermove", drag);
    stage.addEventListener("pointerup", stopDragging);
    stage.addEventListener("pointercancel", stopDragging);
    stage.addEventListener("wheel", handleWheel, { passive: false });

    document.addEventListener("keydown", handleKeydown);
    new ResizeObserver(updateLayout).observe(stage);
  }

  /* ========================================
     Layout: what is shown, and how large
  ======================================== */

  function getVisibleNames() {
    return mode === "both" ? ["case", "media"] : [mode];
  }

  function updateLayout() {
    if (!activeRecord || !renderer || modal.hidden) {
      return;
    }

    stageWidth = stage.clientWidth;
    stageHeight = stage.clientHeight;

    if (!stageWidth || !stageHeight) {
      return;
    }

    const sizes = { case: activeCaseDimensions, media: activeMediaDimensions };
    const names = getVisibleNames();
    const gap = names.length > 1 ? OBJECT_GAP_MM : 0;
    const width = names.reduce((sum, name) => sum + sizes[name].width, gap);
    const height = Math.max(...names.map((name) => sizes[name].height));
    const fit = Math.min((stageHeight * 0.76) / height, (stageWidth * 0.8) / width);

    contentWidth = width * fit;
    contentHeight = height * fit;

    ["case", "media"].forEach((name) => {
      const isVisible = names.includes(name);
      const side = name === "case" ? -1 : 1;
      let x = 0;

      if (names.length > 1) {
        x = side * ((width - sizes[name].width) / 2) * fit;
      } else if (!isVisible) {
        x = side * stageWidth * 0.5;
      }

      layout[name] = { x, size: isVisible ? fit : 0 };
    });

    renderer.resize(stageWidth, stageHeight);
    updateView();

    /* Resizing clears the canvas, so repaint before the next frame. */
    paint();
  }

  function setMode(next, { announce = true } = {}) {
    const available = {
      case: Boolean(activeCaseDimensions),
      media: Boolean(activeMediaDimensions),
      both: Boolean(activeCaseDimensions && activeMediaDimensions),
    };

    if (!available[next]) {
      next = available.case ? "case" : "media";
    }

    mode = next;
    view = { zoom: 1, x: 0, y: 0 };
    stopGliding();

    if (available.both && (appSettings?.get?.("viewerDefault") || "last") === "last") {
      storeLastMode(mode);
    }

    modesElement.hidden = !available.both;
    modesElement.querySelectorAll("button").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.viewerMode === mode));
    });
    modal.querySelector('[data-viewer-side="side"]').textContent =
      mode === "media" ? "Side" : "Spine";

    updateLayout();

    if (announce) {
      statusElement.textContent = `Showing ${
        mode === "both" ? "case and media" : getObjectLabel(mode)
      }`;
    }
  }

  function getObjectLabel(name) {
    return name === "case" ? "case" : activeMediaDimensions?.label || "media";
  }

  /* ========================================
     View: turning, zooming and moving
  ======================================== */

  function clampView() {
    view.zoom = clamp(view.zoom, MIN_ZOOM, MAX_ZOOM);

    const reachX = Math.max(0, (contentWidth * view.zoom - stageWidth * 0.82) / 2);
    const reachY = Math.max(0, (contentHeight * view.zoom - stageHeight * 0.78) / 2);

    view.x = clamp(view.x, -reachX, reachX);
    view.y = clamp(view.y, -reachY, reachY);
  }

  /* Keep the spot under the finger or mouse in place while zooming. */
  function zoomAt(factor, point = { x: 0, y: 0 }) {
    const next = clamp(view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    const change = next / view.zoom;

    view = {
      zoom: next,
      x: point.x - (point.x - view.x) * change,
      y: point.y - (point.y - view.y) * change,
    };
    updateView();
  }

  function isFacing(rotation, side) {
    return (
      Math.abs(rotation.x - SIDES[side].x) < 4 &&
      Math.abs(normalizeAngle(rotation.y - SIDES[side].y)) < 4
    );
  }

  function updateView() {
    ["case", "media"].forEach((name) => {
      rotations[name].x = clamp(rotations[name].x, -MAX_TILT, MAX_TILT);
    });
    clampView();

    const names = getVisibleNames();

    modal.querySelectorAll("[data-viewer-side]").forEach((button) => {
      const isCurrent = names.every((name) =>
        isFacing(rotations[name], button.dataset.viewerSide),
      );
      button.setAttribute("aria-pressed", String(isCurrent));
    });

    const isHome =
      view.zoom === 1 &&
      names.every(
        (name) =>
          Math.abs(rotations[name].x - HOME[name].x) < 1 &&
          Math.abs(normalizeAngle(rotations[name].y - HOME[name].y)) < 1,
      );

    /* Keep focus in the dialog when the button hides itself. */
    if (isHome && document.activeElement === resetButton) {
      stage.focus({ preventScroll: true });
    }

    resetButton.hidden = isHome;
    modal.querySelector('[data-case-control="zoom-in"]').disabled = view.zoom >= MAX_ZOOM;
    modal.querySelector('[data-case-control="zoom-out"]').disabled = view.zoom <= MIN_ZOOM;
    requestRender();
  }

  /* Turn the short way round, however often it has been spun. */
  function turnTo(name, target) {
    const { y } = rotations[name];
    rotations[name] = { x: target.x, y: y + normalizeAngle(target.y - y) };
  }

  function showSide(side) {
    stopGliding();
    getVisibleNames().forEach((name) => turnTo(name, SIDES[side]));
    updateView();
    markUsed();

    const label = side === "side" && mode !== "media" ? "spine" : side;
    statusElement.textContent = `Showing the ${label}`;
  }

  function resetView() {
    stopGliding();
    ["case", "media"].forEach((name) => turnTo(name, HOME[name]));
    view = { zoom: 1, x: 0, y: 0 };
    updateView();
  }

  function applyControl(control) {
    const turn = (x, y) => {
      stopGliding();
      getVisibleNames().forEach((name) => {
        rotations[name].x += x;
        rotations[name].y += y;
      });
      updateView();
    };

    const actions = {
      left: () => turn(0, -30),
      right: () => turn(0, 30),
      up: () => turn(15, 0),
      down: () => turn(-15, 0),
      "zoom-in": () => zoomAt(1.35),
      "zoom-out": () => zoomAt(1 / 1.35),
      reset: resetView,
    };

    actions[control]?.();
    markUsed();
  }

  function markUsed() {
    modal.classList.add("is-used");
  }

  /* ========================================
     Drawing
  ======================================== */

  function paint() {
    if (!renderer) {
      return;
    }

    renderer.draw(
      ["case", "media"]
        .filter((name) => (name === "case" ? activeCaseDimensions : activeMediaDimensions))
        .map((name) => ({
          name,
          x: shown[name].x * shown.zoom + shown.panX,
          y: shown.panY,
          size: shown[name].size * shown.zoom,
          rotation: { x: shown[name].tilt, y: shown[name].turn },
        })),
      stageWidth,
      stageHeight,
    );
  }

  /* `shown` is what is on screen; it eases towards these values. */
  function getTargets() {
    const target = (name) => ({
      x: layout[name].x,
      size: layout[name].size,
      tilt: rotations[name].x,
      turn: rotations[name].y,
    });

    return {
      zoom: view.zoom,
      panX: view.x,
      panY: view.y,
      case: target("case"),
      media: target("media"),
    };
  }

  function snapToTarget() {
    shown = getTargets();
    paint();
  }

  function hasFullMotion() {
    return (appSettings?.getEffectiveMotion?.() || "full") === "full";
  }

  function requestRender() {
    if (!renderer || !activeRecord) {
      return;
    }

    if (!hasFullMotion()) {
      stopGliding();
      snapToTarget();
      return;
    }

    if (frame === null) {
      lastFrameTime = performance.now();
      frame = requestAnimationFrame(renderFrame);
    }
  }

  function stopGliding() {
    velocityX = 0;
    velocityY = 0;
  }

  function stopRendering() {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }

    stopGliding();
  }

  function renderFrame(now) {
    const elapsed = Math.min(48, Math.max(0, now - lastFrameTime));
    lastFrameTime = now;
    frame = null;

    /* Let go mid-swing and the object keeps turning, then settles. */
    const gliding = !dragging && Math.hypot(velocityX, velocityY) > 0.004;

    if (gliding) {
      const decay = Math.exp(-elapsed / GLIDE_TIME);
      rotations[grabbed].y += velocityY * elapsed;
      rotations[grabbed].x += velocityX * elapsed;
      velocityX *= decay;
      velocityY *= decay;
      updateView();
    }

    const targets = getTargets();
    const follow = 1 - Math.exp(-elapsed / (dragging ? DRAG_FOLLOW_TIME : FOLLOW_TIME));
    let distance = 0;

    const ease = (current, target) => {
      Object.keys(target).forEach((key) => {
        if (typeof target[key] === "object") {
          ease(current[key], target[key]);
          return;
        }

        const difference = target[key] - current[key];
        const weight = key === "zoom" || key === "size" ? 100 : 1;
        distance = Math.max(distance, Math.abs(difference) * weight);
        current[key] += difference * follow;
      });
    };

    ease(shown, targets);

    if (gliding || distance > 0.05) {
      paint();

      if (frame === null) {
        frame = requestAnimationFrame(renderFrame);
      }
    } else {
      snapToTarget();
    }
  }

  /* ========================================
     Mouse, touch and trackpad
  ======================================== */

  /* Position measured from the middle of the stage. */
  function getStagePoint({ clientX, clientY }) {
    const bounds = stage.getBoundingClientRect();
    return {
      x: clientX - bounds.left - bounds.width / 2,
      y: clientY - bounds.top - bounds.height / 2,
    };
  }

  /* With both on screen, the nearest one is the one you meant. */
  function findObject(point) {
    if (mode !== "both") {
      return mode;
    }

    const reach = (name, dimensions) =>
      Math.abs(point.x - view.x - layout[name].x * view.zoom) -
      (dimensions.width / 2) * layout[name].size * view.zoom;

    return reach("case", activeCaseDimensions) <= reach("media", activeMediaDimensions)
      ? "case"
      : "media";
  }

  function getPinch() {
    if (pointers.size < 2) {
      return null;
    }

    const [first, second] = [...pointers.values()];

    return {
      distance: Math.hypot(first.x - second.x, first.y - second.y),
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
    };
  }

  function startDragging(event) {
    const isMoving = event.button === 1 || (event.button === 0 && event.shiftKey);

    if (!renderer || (event.button !== 0 && !isMoving)) {
      return;
    }

    if (isMoving) {
      event.preventDefault();
    }

    const point = getStagePoint(event);

    if (!pointers.size) {
      grabbed = findObject(point);
      travelled = 0;
    } else {
      travelled = Infinity;
    }

    pointers.set(event.pointerId, point);
    dragging = true;
    moving = isMoving;
    pinch = getPinch();
    lastMoveTime = event.timeStamp;
    stopGliding();
    stage.classList.add("is-dragging");
    stage.setPointerCapture(event.pointerId);
  }

  function drag(event) {
    const previous = pointers.get(event.pointerId);

    if (!previous) {
      return;
    }

    const point = getStagePoint(event);
    const deltaX = point.x - previous.x;
    const deltaY = point.y - previous.y;

    travelled += Math.abs(deltaX) + Math.abs(deltaY);
    pointers.set(event.pointerId, point);

    if (travelled > TAP_DISTANCE) {
      markUsed();
    }

    /* Two fingers zoom and move at the same time. */
    if (pinch) {
      const next = getPinch();
      view.x += next.x - pinch.x;
      view.y += next.y - pinch.y;
      zoomAt(next.distance / Math.max(1, pinch.distance), next);
      pinch = next;
      return;
    }

    if (moving) {
      view.x += deltaX;
      view.y += deltaY;
      updateView();
      return;
    }

    const turnY = deltaX * TURN_SPEED;
    const turnX = -deltaY * TURN_SPEED;
    const elapsed = Math.max(8, event.timeStamp - lastMoveTime);

    rotations[grabbed].y += turnY;
    rotations[grabbed].x += turnX;
    velocityY = velocityY * 0.6 + (turnY / elapsed) * 0.4;
    velocityX = velocityX * 0.6 + (turnX / elapsed) * 0.4;

    /* Cap the overall speed, so a flick keeps the direction it was made in. */
    const speed = Math.hypot(velocityX, velocityY);

    if (speed > MAX_GLIDE_SPEED) {
      velocityX *= MAX_GLIDE_SPEED / speed;
      velocityY *= MAX_GLIDE_SPEED / speed;
    }

    lastMoveTime = event.timeStamp;
    updateView();
  }

  function stopDragging(event) {
    if (!pointers.delete(event.pointerId)) {
      return;
    }

    pinch = getPinch();

    if (pointers.size) {
      return;
    }

    dragging = false;
    moving = false;
    stage.classList.remove("is-dragging");

    /* Holding still before letting go means "stay there". */
    if (event.type === "pointercancel" || event.timeStamp - lastMoveTime > 70) {
      stopGliding();
    }

    if (event.type === "pointerup" && travelled < TAP_DISTANCE) {
      stopGliding();
      handleTap(event);
    }

    requestRender();
  }

  /* One tap picks an object out of the pair; two taps zoom in or back. */
  function handleTap(event) {
    if (mode === "both") {
      lastTapTime = 0;
      markUsed();
      setMode(grabbed);
      return;
    }

    if (event.timeStamp - lastTapTime > DOUBLE_TAP_TIME) {
      lastTapTime = event.timeStamp;
      return;
    }

    lastTapTime = 0;
    markUsed();

    if (view.zoom > 1.05) {
      view = { zoom: 1, x: 0, y: 0 };
      updateView();
    } else {
      zoomAt(2.2 / view.zoom, getStagePoint(event));
    }
  }

  function handleWheel(event) {
    if (!renderer) {
      return;
    }

    event.preventDefault();
    markUsed();

    /* Lines (mouse wheel in Firefox) are far coarser than pixels. */
    const unit = event.deltaMode === 1 ? 24 : 1;
    const speed = event.ctrlKey ? 0.01 : 0.0016;
    const delta = clamp(event.deltaY * unit, -120, 120);

    zoomAt(Math.exp(-delta * speed), getStagePoint(event));
  }

  /* ========================================
     Keyboard
  ======================================== */

  function trapFocus(event) {
    const focusable = [...modal.querySelectorAll("button, [tabindex='0']")].filter(
      (element) => !element.disabled && element.getClientRects().length,
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleKeydown(event) {
    if (!modal || modal.hidden) {
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }

    if (event.key === "Tab") {
      trapFocus(event);
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey || !renderer) {
      return;
    }

    const actions = {
      ArrowLeft: () => applyControl("left"),
      ArrowRight: () => applyControl("right"),
      ArrowUp: () => applyControl("up"),
      ArrowDown: () => applyControl("down"),
      "+": () => applyControl("zoom-in"),
      "=": () => applyControl("zoom-in"),
      "-": () => applyControl("zoom-out"),
      0: () => applyControl("reset"),
      1: () => showSide("front"),
      2: () => showSide("side"),
      3: () => showSide("back"),
      c: () => setMode("case"),
      b: () => setMode("both"),
      m: () => setMode("media"),
    };
    const action = actions[event.key.toLowerCase()] || actions[event.key];

    if (action) {
      event.preventDefault();
      action();
    }
  }

  /* ========================================
     Opening and closing
  ======================================== */

  function updateDimensions() {
    dimensionsElement.replaceChildren(
      ...[activeCaseDimensions, activeMediaDimensions].filter(Boolean).map((dimensions) => {
        const row = document.createElement("p");
        const label = document.createElement("strong");
        label.textContent = dimensions.label;
        row.append(label, ` ${dimensions.dimensionLabel}`);
        return row;
      }),
    );
  }

  function open(record, { trigger = null } = {}) {
    const normalized = normalizeRecord(record);

    if (!normalized) {
      console.warn("Shelfmark: This record does not contain enough physical data for the viewer.");
      return;
    }

    const caseDimensions = getCaseDimensions(normalized.game);
    const mediaDimensions = getMediaDimensions(normalized.item, normalized.game);

    if (!caseDimensions && !mediaDimensions) {
      console.warn("Shelfmark: This game does not have a supported case or physical media format.");
      return;
    }

    createModal();

    activeRecord = normalized;
    activeCaseDimensions = caseDimensions;
    activeMediaDimensions = mediaDimensions;
    activeTrigger = trigger || document.activeElement;

    const { item, game } = normalized;

    titleElement.textContent = item.title || "Physical copy";
    subtitleElement.textContent = [
      game.platform,
      item.region,
      game.edition && game.edition !== "Standard Edition" ? game.edition : null,
    ]
      .filter(Boolean)
      .join(" · ");
    modal.querySelector('[data-viewer-mode="media"]').textContent =
      MEDIA_TAB_LABELS[mediaDimensions?.definition.shape] || "Cartridge";
    hintElement.textContent = window.matchMedia("(pointer: coarse)").matches
      ? "Drag to turn, pinch to zoom"
      : "Drag to turn, scroll to zoom";

    updateDimensions();
    rotations = { case: { ...HOME.case }, media: { ...HOME.media } };

    modal.hidden = false;
    modal.classList.remove("is-used");
    document.body.classList.add("case-viewer-open");

    if (renderer) {
      buildScene();
    } else {
      showFlatPictures(normalized);
    }

    shown = getTargets();
    setMode(getInitialMode(), { announce: false });
    shown = getTargets();

    /* Swing in from the spine so it reads as a solid object at once. */
    if (renderer && hasFullMotion()) {
      shown.case.turn += 60;
      shown.media.turn -= 60;
      paint();
      requestRender();
    }

    stage.focus({ preventScroll: true });
  }

  function close() {
    if (!modal || modal.hidden) {
      return;
    }

    dragging = false;
    pinch = null;
    pointers.clear();
    stopRendering();
    stage.classList.remove("is-dragging");

    /* The last picture stays on the canvas while the dialog fades out. */
    activeSceneId += 1;
    modal.hidden = true;
    document.body.classList.remove("case-viewer-open");

    activeRecord = null;
    activeCaseDimensions = null;
    activeMediaDimensions = null;

    if (activeTrigger instanceof HTMLElement && activeTrigger.isConnected) {
      activeTrigger.focus();
    }

    activeTrigger = null;
  }

  window.ShelfmarkCaseViewer = {
    open,
    close,
  };
})();
