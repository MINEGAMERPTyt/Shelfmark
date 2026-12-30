(() => {
  /* ========================================
     Shelfmark
     Physical 3D Renderer

     Draws cases, discs, UMDs and cartridges as solid objects.
     Every object starts as a flat outline that is given its real
     thickness, so it looks right from any side. Sizes are in
     millimetres, with Y pointing up and Z towards the viewer.
  ======================================== */

  const VERTEX_SHADER = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec2 aUv;

    uniform mat3 uRotation;
    uniform float uSize;
    uniform float uCamera;
    uniform float uReach;
    uniform vec2 uOffset;
    uniform vec2 uPixels;

    varying vec3 vNormal;
    varying vec3 vPoint;
    varying vec2 vUv;

    void main() {
      vec3 point = uRotation * aPosition;
      float w = 1.0 - point.z / uCamera;
      float near = 1.0 - uReach / uCamera;
      float far = 1.0 + uReach / uCamera;
      vec2 place = (point.xy * uSize + uOffset * w) * 2.0 / uPixels;

      vNormal = uRotation * aNormal;
      vPoint = point;
      vUv = aUv;
      gl_Position = vec4(
        place,
        (far + near) / (far - near) * w - 2.0 * far * near / (far - near),
        w
      );
    }
  `;

  const FRAGMENT_SHADER = `
    precision highp float;

    uniform mat3 uRotation;
    uniform vec3 uColor;
    uniform sampler2D uTexture;
    uniform float uHasTexture;
    uniform float uGloss;
    uniform float uMirror;
    uniform float uSheen;
    uniform float uCamera;

    varying vec3 vNormal;
    varying vec3 vPoint;
    varying vec2 vUv;

    /* Blur widens and dims a band that would be thinner than a pixel. */
    float band(float distance, float width, float blur) {
      float size = width + blur;
      return (1.0 - smoothstep(0.0, size, abs(distance))) * width / size;
    }

    void main() {
      vec3 normal = normalize(vNormal);
      vec3 light = normalize(vec3(-0.35, 0.55, 0.75));
      vec3 eye = normalize(vec3(-vPoint.xy, uCamera - vPoint.z));
      vec3 halfway = normalize(light + eye);
      vec3 color = uColor;

      if (uHasTexture > 0.5) {
        vec4 art = texture2D(uTexture, vUv);
        color = art.rgb + color * (1.0 - art.a);
      }

      /* The data side of a disc splits light into a rainbow. */
      if (uMirror > 0.5) {
        vec2 spot = vUv * 2.0 - 1.0;
        float radius = length(spot);

        if (radius > 0.34) {
          vec3 groove = uRotation * vec3(spot.y, -spot.x, 0.0) / radius;
          float bend = abs(dot(halfway, groove));
          vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (bend * 2.6 - vec3(0.0, 0.33, 0.67)));
          float strength = smoothstep(0.02, 0.16, bend) * (1.0 - smoothstep(0.3, 0.75, bend));
          color = vec3(0.58, 0.6, 0.62) + 0.34 * exp(-bend * bend * 260.0);
          color = mix(color, color * 0.55 + rainbow * 0.6, strength * 0.36);
        } else {
          color = vec3(0.72, 0.75, 0.76) - 0.1 * smoothstep(0.31, 0.34, radius);
        }
      }

      float fill = max(dot(normal, normalize(vec3(0.8, -0.1, 0.5))), 0.0);
      float diffuse = 0.6 + 0.42 * max(dot(normal, light), 0.0) + 0.2 * fill;
      float shine = pow(max(dot(normal, halfway), 0.0), 70.0) * uGloss;

      /* Plastic catches soft bands of light, and brightens at its edges. */
      if (uSheen > 0.0) {
        vec3 bounce = reflect(-eye, normal);
        float across = bounce.x + bounce.y * 0.45;
        float blur = 0.0;
        float bands =
          band(across - 0.76, 0.07, blur) +
          band(across - 0.2, 0.05, blur) * 0.7 +
          band(across + 0.42, 0.07, blur) +
          band(across + 0.8, 0.05, blur) * 0.7;
        float rim = pow(1.0 - max(dot(normal, eye), 0.0), 3.0);

        shine += (bands * 0.16 + rim * 0.22) * uSheen;
      }

      gl_FragColor = vec4(min(color * diffuse + shine, 1.0), 1.0);
    }
  `;

  /*
    WebGL 2 can keep the shading of very thin edges from spilling outside
    them ("centroid"), which otherwise shows up as bright specks.
  */
  function toModernShader(source, isVertex) {
    const modern = source
      .replace(/attribute /g, "in ")
      .replace("varying vec3 vNormal", `centroid ${isVertex ? "out" : "in"} vec3 vNormal`)
      .replace(/varying /g, isVertex ? "out " : "in ")
      .replace(/texture2D\(/g, "texture(")
      .replace("gl_FragColor", "outColor")
      .replace("float blur = 0.0;", "float blur = fwidth(across) * 2.0;");

    return isVertex
      ? `#version 300 es\n${modern}`
      : `#version 300 es\n${modern.replace("precision highp float;", "precision highp float;\n    out vec4 outColor;")}`;
  }

  const MAX_TEXTURE_SIZE = 2048;

  /* ========================================
     Outlines (counter-clockwise lists of [x, y])
  ======================================== */

  function rectangleOutline(width, height, radius = 0) {
    const x = width / 2;
    const y = height / 2;

    if (radius <= 0) {
      return [[-x, y], [-x, -y], [x, -y], [x, y]];
    }

    const steps = 6;
    const points = [];

    [
      [x - radius, y - radius, 0],
      [-x + radius, y - radius, 90],
      [-x + radius, -y + radius, 180],
      [x - radius, -y + radius, 270],
    ].forEach(([centerX, centerY, start]) => {
      for (let step = 0; step <= steps; step += 1) {
        const angle = ((start + (step / steps) * 90) * Math.PI) / 180;
        points.push([
          centerX + Math.cos(angle) * radius,
          centerY + Math.sin(angle) * radius,
        ]);
      }
    });

    return points;
  }

  function circleOutline(radius, steps = 96) {
    return Array.from({ length: steps }, (_, index) => {
      const angle = (index / steps) * Math.PI * 2;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    });
  }

  function signedArea(points) {
    return (
      points.reduce((sum, [x, y], index) => {
        const [nextX, nextY] = points[(index + 1) % points.length];
        return sum + x * nextY - nextX * y;
      }, 0) / 2
    );
  }

  /* Drop points that sit on a nearly straight line between others. */
  function simplify(points, tolerance) {
    if (points.length < 3) {
      return points;
    }

    const [startX, startY] = points[0];
    const [endX, endY] = points[points.length - 1];
    const length = Math.hypot(endX - startX, endY - startY);
    let farthest = 0;
    let index = 0;

    for (let i = 1; i < points.length - 1; i += 1) {
      const [x, y] = points[i];
      const distance =
        length < 1e-6
          ? Math.hypot(x - startX, y - startY)
          : Math.abs((endX - startX) * (startY - y) - (startX - x) * (endY - startY)) / length;

      if (distance > farthest) {
        farthest = distance;
        index = i;
      }
    }

    if (farthest <= tolerance) {
      return [points[0], points[points.length - 1]];
    }

    return [
      ...simplify(points.slice(0, index + 1), tolerance).slice(0, -1),
      ...simplify(points.slice(index), tolerance),
    ];
  }

  /*
    Follow the edge of a silhouette image and return it as an outline
    that fills a 1 × 1 square centred on 0, or null if there is none.
  */
  function traceOutline(image) {
    const width = (image.naturalWidth || image.width) + 2;
    const height = (image.naturalHeight || image.height) + 2;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 1, 1);

    const { data } = context.getImageData(0, 0, width, height);
    const alpha = (x, y) => data[(y * width + x) * 4 + 3];
    const LEVEL = 127.5;
    const links = new Map();

    /* Marching squares: each cell links one crossed edge to the next. */
    for (let y = 0; y < height - 1; y += 1) {
      for (let x = 0; x < width - 1; x += 1) {
        const corners = [alpha(x, y), alpha(x + 1, y), alpha(x + 1, y + 1), alpha(x, y + 1)];
        const inside = corners.map((value) => value > LEVEL);

        if (inside.every((value) => value === inside[0])) {
          continue;
        }

        const mix = (from, to) => (LEVEL - corners[from]) / (corners[to] - corners[from]);
        const edges = [
          () => ({ key: `h${x},${y}`, point: [x + mix(0, 1), y] }),
          () => ({ key: `v${x + 1},${y}`, point: [x + 1, y + mix(1, 2)] }),
          () => ({ key: `h${x},${y + 1}`, point: [x + mix(3, 2), y + 1] }),
          () => ({ key: `v${x},${y}`, point: [x, y + mix(0, 3)] }),
        ];
        const enters = [];
        const leaves = [];

        for (let side = 0; side < 4; side += 1) {
          const next = (side + 1) % 4;

          if (inside[side] && !inside[next]) {
            enters.push(edges[side]());
          } else if (!inside[side] && inside[next]) {
            leaves.push(edges[side]());
          }
        }

        enters.forEach((enter, index) => {
          links.set(enter.key, { point: enter.point, next: leaves[index].key });
        });
      }
    }

    let best = null;
    let bestArea = 0;

    while (links.size) {
      const loop = [];
      let key = links.keys().next().value;

      while (links.has(key)) {
        const link = links.get(key);
        links.delete(key);
        loop.push([link.point[0], -link.point[1]]);
        key = link.next;
      }

      const area = loop.length > 8 ? Math.abs(signedArea(loop)) : 0;

      if (area > bestArea) {
        bestArea = area;
        best = loop;
      }
    }

    if (!best) {
      return null;
    }

    /* Iron out the pixel steps left by the image. */
    for (let pass = 0; pass < 5; pass += 1) {
      best = best.map(([x, y], index) => {
        const before = best[(index + best.length - 1) % best.length];
        const after = best[(index + 1) % best.length];
        return [(before[0] + x * 2 + after[0]) / 4, (before[1] + y * 2 + after[1]) / 4];
      });
    }

    const xs = best.map(([x]) => x);
    const ys = best.map(([, y]) => y);
    const left = Math.min(...xs);
    const bottom = Math.min(...ys);
    const spanX = Math.max(...xs) - left;
    const spanY = Math.max(...ys) - bottom;

    /* Simplify in two halves, because a loop has no start or end. */
    const middle = Math.floor(best.length / 2);
    const tolerance = Math.max(spanX, spanY) * 0.0006;
    const outline = [
      ...simplify(best.slice(0, middle + 1), tolerance).slice(0, -1),
      ...simplify([...best.slice(middle), best[0]], tolerance).slice(0, -1),
    ].map(([x, y]) => [(x - left) / spanX - 0.5, (y - bottom) / spanY - 0.5]);

    if (outline.length < 3) {
      return null;
    }

    return signedArea(outline) < 0 ? outline.reverse() : outline;
  }

  /* Ear clipping: split a simple outline into triangles. */
  function triangulate(points) {
    const remaining = points.map((_, index) => index);
    const triangles = [];
    const cross = (a, b, c) =>
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

    while (remaining.length > 3) {
      let clipped = false;

      for (let i = 0; i < remaining.length; i += 1) {
        const before = remaining[(i + remaining.length - 1) % remaining.length];
        const current = remaining[i];
        const after = remaining[(i + 1) % remaining.length];
        const a = points[before];
        const b = points[current];
        const c = points[after];

        if (cross(a, b, c) <= 0) {
          continue;
        }

        const blocked = remaining.some((index) => {
          if (index === before || index === current || index === after) {
            return false;
          }

          const point = points[index];
          return cross(a, b, point) >= 0 && cross(b, c, point) >= 0 && cross(c, a, point) >= 0;
        });

        if (!blocked) {
          triangles.push([before, current, after]);
          remaining.splice(i, 1);
          clipped = true;
          break;
        }
      }

      if (!clipped) {
        /* Only points on a straight line are left, so nothing is lost. */
        remaining.splice(0, 1);
      }
    }

    triangles.push([...remaining]);
    return triangles;
  }

  /* ========================================
     Solid objects
  ======================================== */

  /* Outward direction of each side of an outline, and how to shrink it. */
  function inspectOutline(points) {
    const sides = points.map(([x, y], index) => {
      const [nextX, nextY] = points[(index + 1) % points.length];
      const length = Math.hypot(nextX - x, nextY - y) || 1;
      return [(nextY - y) / length, (x - nextX) / length];
    });

    const inset = (distance) =>
      points.map(([x, y], index) => {
        const before = sides[(index + sides.length - 1) % sides.length];
        const after = sides[index];
        const scale = 1 / Math.max(0.35, 1 + before[0] * after[0] + before[1] * after[1]);
        return [
          x - (before[0] + after[0]) * scale * distance,
          y - (before[1] + after[1]) * scale * distance,
        ];
      });

    /* Curves are shaded smoothly; real corners stay crisp. */
    const shade = (side, neighbour) => {
      const a = sides[side];
      const b = sides[(neighbour + sides.length) % sides.length];

      if (a[0] * b[0] + a[1] * b[1] < 0.8) {
        return a;
      }

      const length = Math.hypot(a[0] + b[0], a[1] + b[1]);
      return [(a[0] + b[0]) / length, (a[1] + b[1]) / length];
    };

    return { inset, shade };
  }

  /*
    Turn an outline into a solid with softened edges. The result is one
    vertex list per surface, so each can have its own picture or colour.
  */
  function buildSolid({ outline, hole = null, width, height, depth }) {
    const bevel = Math.min(0.55, depth * 0.2);
    const parts = { front: [], back: [], edge: [] };
    const top = depth / 2;
    const faceWidth = width - bevel * 2;
    const faceHeight = height - bevel * 2;

    const push = (part, x, y, z, normal, u = 0, v = 0) => {
      parts[part].push(x, y, z, normal[0], normal[1], normal[2], u, v);
    };

    const pushCap = (triangles, points) => {
      triangles.forEach((triangle) => {
        triangle.forEach((index) => {
          const [x, y] = points[index];
          const u = x / faceWidth;
          const v = 0.5 - y / faceHeight;
          push("front", x, y, top, [0, 0, 1], 0.5 + u, v);
          push("back", x, y, -top, [0, 0, -1], 0.5 - u, v);
        });
      });
    };

    const shapeOf = (points) => {
      const { inset, shade } = inspectOutline(points);
      return { inset: inset(bevel), shade };
    };

    const pushQuad = (part, corners) => {
      [0, 1, 2, 0, 2, 3].forEach((index) => push(part, ...corners[index]));
    };

    const pushWalls = (points, { inset, shade }) => {
      points.forEach((start, index) => {
        const next = (index + 1) % points.length;
        const end = points[next];
        const from = shade(index, index - 1);
        const to = shade(index, index + 1);
        const wall = top - bevel;
        const tilt = (normal, z) => [normal[0] * 0.707, normal[1] * 0.707, z * 0.707];

        pushQuad("edge", [
          [start[0], start[1], wall, [...from, 0], 1, 0],
          [end[0], end[1], wall, [...to, 0], 1, 1],
          [end[0], end[1], -wall, [...to, 0], 0, 1],
          [start[0], start[1], -wall, [...from, 0], 0, 0],
        ]);

        [1, -1].forEach((side) => {
          pushQuad("edge", [
            [inset[index][0], inset[index][1], top * side, tilt(from, side)],
            [inset[next][0], inset[next][1], top * side, tilt(to, side)],
            [end[0], end[1], wall * side, tilt(to, side)],
            [start[0], start[1], wall * side, tilt(from, side)],
          ]);
        });
      });
    };

    const outer = shapeOf(outline);
    pushWalls(outline, outer);

    if (hole) {
      /* Walking the hole the other way makes its walls face inwards. */
      const inner = [...hole].reverse();
      const innerShape = shapeOf(inner);
      const count = outline.length;
      const ring = [...innerShape.inset].reverse();
      const points = [...outer.inset, ...ring];
      const triangles = [];

      for (let index = 0; index < count; index += 1) {
        const next = (index + 1) % count;
        triangles.push([index, next, count + next], [index, count + next, count + index]);
      }

      pushWalls(inner, innerShape);
      pushCap(triangles, points);
    } else {
      pushCap(triangulate(outer.inset), outer.inset);
    }

    return parts;
  }

  /* ========================================
     Game cases
  ======================================== */

  /* Rounded where a case opens, nearly square at the spine. */
  function caseOutline(width, height, { corner, radius, notch }) {
    const x = width / 2;
    const y = height / 2;
    const spineCorner = Math.min(corner, radius + 0.2);
    const points = [];

    const pushCorner = (centerX, centerY, size, start) => {
      for (let step = 0; step <= 6; step += 1) {
        const angle = ((start + step * 15) * Math.PI) / 180;
        points.push([centerX + Math.cos(angle) * size, centerY + Math.sin(angle) * size]);
      }
    };

    pushCorner(-x + spineCorner, y - spineCorner, spineCorner, 90);
    pushCorner(-x + spineCorner, -y + spineCorner, spineCorner, 180);
    pushCorner(x - corner, -y + corner, corner, 270);

    if (notch) {
      /* The dip your thumb goes in to open it. */
      for (let step = 0; step <= 16; step += 1) {
        const place = step / 16;
        const depth = (1 - Math.cos(place * Math.PI * 2)) / 2;
        points.push([x - depth * notch.depth, (place - 0.5) * notch.height]);
      }
    }

    pushCorner(x - corner, y - corner, corner, 0);
    return points;
  }

  /*
    Build a case from what a real one is made of: two halves with a seam
    between them, a solid spine, and the paper insert under the sleeve.
    A carton is one piece, with a tuck flap at the top and bottom.
  */
  function buildCase({ width, height, depth, style }) {
    const parts = { edge: [], seam: [], line: [], front: [], back: [], spine: [] };
    const x = width / 2;
    const top = depth / 2;
    const { radius, gap, marginX, marginY, wraps } = style;

    const push = (part, point, normal, u = 0, v = 0) => {
      parts[part].push(...point, ...normal, u, v);
    };

    const pushQuad = (part, corners) => {
      [0, 1, 2, 0, 2, 3].forEach((index) => push(part, ...corners[index]));
    };

    /* Join copies of an outline at different depths, closed at both ends. */
    const sweep = (part, outline, rings) => {
      const { inset, shade } = inspectOutline(outline);
      const layers = rings.map((ring) => inset(ring.inset));

      rings.slice(1).forEach((ring, index) => {
        const previous = rings[index];

        outline.forEach((_, side) => {
          const next = (side + 1) % outline.length;
          const from = shade(side, side - 1);
          const to = shade(side, side + 1);
          const corner = (layer, point, normal, { z, out }) => [
            [...layers[layer][point], z],
            [normal[0] * out, normal[1] * out, Math.sqrt(1 - out * out) * Math.sign(ring.side)],
          ];

          pushQuad(part, [
            corner(index, side, from, previous),
            corner(index, next, to, previous),
            corner(index + 1, next, to, ring),
            corner(index + 1, side, from, ring),
          ]);
        });
      });

      [
        [0, rings[0]],
        [rings.length - 1, rings[rings.length - 1]],
      ].forEach(([layer, { z }]) => {
        const facing = layer === 0 ? 1 : -1;
        triangulate(layers[layer]).forEach((triangle) => {
          triangle.forEach((index) => push(part, [...layers[layer][index], z], [0, 0, facing]));
        });
      });
    };

    /* The rounded outer edge, from the flat face down to the side wall. */
    const roundedEdge = (side) =>
      [90, 67.5, 45, 22.5, 0].map((degrees) => {
        const angle = (degrees * Math.PI) / 180;
        return {
          inset: radius * (1 - Math.cos(angle)),
          z: side * (top - radius * (1 - Math.sin(angle))),
          out: Math.cos(angle),
          side,
        };
      });

    const outline = caseOutline(width, height, style);

    if (gap) {
      const lip = 0.3;

      sweep("edge", outline, [
        ...roundedEdge(1),
        { inset: 0, z: gap / 2 + lip, out: 1, side: 1 },
        { inset: lip, z: gap / 2, out: 1, side: 1 },
      ]);
      sweep("edge", outline, [
        { inset: lip, z: -gap / 2, out: 1, side: -1 },
        { inset: 0, z: -gap / 2 - lip, out: 1, side: -1 },
        ...roundedEdge(-1).reverse(),
      ]);

      const flat = (z) => ({ inset: 0, z, out: 1, side: 1 });
      const coreInset = (style.notch?.depth || 0) + 1;
      sweep("seam", rectangleOutline(width - coreInset * 2, height - coreInset * 2), [
        flat(gap),
        flat(-gap),
      ]);

      const hinge = rectangleOutline(3, height - 1.4).map(([px, py]) => [px - x + 1.5, py]);
      sweep("edge", hinge, [flat(gap), flat(-gap)]);
    } else {
      sweep("edge", outline, [...roundedEdge(1), ...roundedEdge(-1).reverse()]);

      [1, -1].forEach((side) => {
        const y = (height / 2 + 0.05) * side;
        const pushLine = (left, right, back, front) => {
          pushQuad(
            "seam",
            [[left, back], [right, back], [right, front], [left, front]].map(([px, z]) => [
              [px, y, z],
              [0, side, 0],
            ]),
          );
        };

        pushLine(-x + 1.2, x - 1.2, -top + 0.9, -top + 1.3);
        pushLine(-x + 1.2, -x + 1.55, -top + 0.9, top - radius);
        pushLine(x - 1.55, x - 1.2, -top + 0.9, top - radius);
      });
    }

    /* Printed panels follow the curve of the spine, as folded paper does. */
    const bend = (degrees, facing, lift) => {
      const angle = (degrees * Math.PI) / 180;
      const normal = [-Math.cos(angle), 0, Math.sin(angle) * facing];
      return {
        point: [
          -x + radius + normal[0] * (radius + lift),
          facing * (top - radius) + normal[2] * (radius + lift),
        ],
        normal,
      };
    };

    const pushPanel = (part, path, halfHeight, flip) => {
      const lengths = [0];
      path.slice(1).forEach(({ point }, index) => {
        const [px, pz] = path[index].point;
        lengths.push(lengths[index] + Math.hypot(point[0] - px, point[1] - pz));
      });
      const total = lengths[lengths.length - 1];

      path.slice(1).forEach((end, index) => {
        const start = path[index];
        const place = (value) => (flip ? 1 - value / total : value / total);
        const corner = ({ point, normal }, y, u, v) => [[point[0], y, point[1]], normal, u, v];

        pushQuad(part, [
          corner(start, halfHeight, place(lengths[index]), 0),
          corner(end, halfHeight, place(lengths[index + 1]), 0),
          corner(end, -halfHeight, place(lengths[index + 1]), 1),
          corner(start, -halfHeight, place(lengths[index]), 1),
        ]);
      });
    };

    /* A thin shadow line under each panel shows the edge of the paper. */
    const layers = [["line", 0.05, gap ? 0.35 : 0], ["", 0.1, 0]];

    layers.forEach(([part, lift, extra]) => {
      const halfHeight = height / 2 - marginY + extra;

      [1, -1].forEach((facing) => {
        const flat = (px) => ({ point: [px, facing * (top + lift)], normal: [0, 0, facing] });
        const start = wraps
          ? [45, 60, 75, 90].map((degrees) => bend(degrees, facing, lift))
          : [flat(-x + marginX - extra)];

        pushPanel(
          part || (facing > 0 ? "front" : "back"),
          [...start, flat(x - marginX + extra)],
          halfHeight,
          facing < 0,
        );
      });

      const wall = (z) => ({ point: [-x - lift, z], normal: [-1, 0, 0] });
      const reach = top - radius - (wraps ? 0 : 0.4) + extra;

      pushPanel(
        part || "spine",
        wraps
          ? [
              ...[45, 30, 15, 0].map((degrees) => bend(degrees, -1, lift)),
              ...[0, 15, 30, 45].map((degrees) => bend(degrees, 1, lift)),
            ]
          : [wall(-reach), wall(reach)],
        halfHeight,
        false,
      );
    });

    return parts;
  }

  /* ========================================
     WebGL
  ======================================== */

  function create(canvas) {
    const options = { alpha: true, antialias: true, premultipliedAlpha: true };
    const gl = canvas.getContext("webgl2", options) || canvas.getContext("webgl", options);

    if (!gl) {
      return null;
    }

    const isModern =
      typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
    const program = gl.createProgram();

    [
      [gl.VERTEX_SHADER, VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
    ].forEach(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(
        shader,
        isModern ? toModernShader(source, type === gl.VERTEX_SHADER) : source,
      );
      gl.compileShader(shader);

      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        console.error("Shelfmark: 3D shader failed.", gl.getShaderInfoLog(shader));
      }

      gl.attachShader(program, shader);
    });

    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("Shelfmark: 3D program failed.", gl.getProgramInfoLog(program));
      return null;
    }

    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);

    const attributes = [
      [gl.getAttribLocation(program, "aPosition"), 3, 0],
      [gl.getAttribLocation(program, "aNormal"), 3, 12],
      [gl.getAttribLocation(program, "aUv"), 2, 24],
    ];
    const uniforms = {};

    [
      "uRotation",
      "uSize",
      "uCamera",
      "uReach",
      "uOffset",
      "uPixels",
      "uColor",
      "uTexture",
      "uHasTexture",
      "uGloss",
      "uMirror",
      "uSheen",
    ].forEach((name) => {
      uniforms[name] = gl.getUniformLocation(program, name);
    });

    attributes.forEach(([location]) => gl.enableVertexAttribArray(location));

    const anisotropy = gl.getExtension("EXT_texture_filter_anisotropic");
    const maxSize = Math.min(MAX_TEXTURE_SIZE, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const objects = new Map();

    function removeObject(name) {
      Object.values(objects.get(name)?.parts || {}).forEach((part) => {
        gl.deleteBuffer(part.buffer);
        gl.deleteTexture(part.texture);
      });
      objects.delete(name);
    }

    /*
      `surfaces` gives each part its colour, gloss and mirror setting;
      anything left out uses the colour of the edge.
    */
    function setObject(name, shape, surfaces) {
      removeObject(name);

      const parts = {};

      Object.entries(shape.style ? buildCase(shape) : buildSolid(shape)).forEach(([key, vertices]) => {
        if (!vertices.length) {
          return;
        }

        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);

        parts[key] = {
          buffer,
          count: vertices.length / 8,
          texture: null,
          color: surfaces.edge.color,
          gloss: 0.12,
          mirror: false,
          sheen: 0,
          ...surfaces[key],
        };
      });

      objects.set(name, {
        parts,
        reach: Math.hypot(shape.width, shape.height, shape.depth) / 2 + 1,
        camera: Math.max(shape.width, shape.height) * 5,
      });
    }

    function setColor(name, key, color) {
      const part = objects.get(name)?.parts[key];

      if (part) {
        part.color = color;
      }
    }

    function setPicture(name, key, picture) {
      const part = objects.get(name)?.parts[key];

      if (!part) {
        return;
      }

      const sourceWidth = picture.naturalWidth || picture.width;
      const sourceHeight = picture.naturalHeight || picture.height;
      const fit = Math.min(1, maxSize / Math.max(sourceWidth, sourceHeight));
      let width = Math.max(1, Math.round(sourceWidth * fit));
      let height = Math.max(1, Math.round(sourceHeight * fit));

      if (!isModern) {
        /* WebGL 1 only smooths pictures whose sides are powers of two. */
        width = Math.min(maxSize, 2 ** Math.ceil(Math.log2(width)));
        height = Math.min(maxSize, 2 ** Math.ceil(Math.log2(height)));
      }

      let source = picture;

      if (width !== sourceWidth || height !== sourceHeight) {
        source = document.createElement("canvas");
        source.width = width;
        source.height = height;
        const context = source.getContext("2d");
        context.imageSmoothingQuality = "high";
        context.drawImage(picture, 0, 0, width, height);
      }

      gl.deleteTexture(part.texture);
      part.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, part.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      if (anisotropy) {
        gl.texParameterf(
          gl.TEXTURE_2D,
          anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,
          Math.min(8, gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)),
        );
      }
    }

    function resize(width, height) {
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.round(width * density));
      const pixelHeight = Math.max(1, Math.round(height * density));

      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
    }

    /* x and y are CSS pixels from the centre; size is pixels per mm. */
    function draw(placements, width, height) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(uniforms.uPixels, width, height);
      gl.uniform1i(uniforms.uTexture, 0);

      placements.forEach(({ name, x, y, size, rotation }) => {
        const object = objects.get(name);

        if (!object || size < 0.01) {
          return;
        }

        const tilt = (-rotation.x * Math.PI) / 180;
        const turn = (rotation.y * Math.PI) / 180;
        const [sinX, cosX] = [Math.sin(tilt), Math.cos(tilt)];
        const [sinY, cosY] = [Math.sin(turn), Math.cos(turn)];

        gl.uniformMatrix3fv(uniforms.uRotation, false, [
          cosY, sinX * sinY, -cosX * sinY,
          0, cosX, sinX,
          sinY, -sinX * cosY, cosX * cosY,
        ]);
        gl.uniform1f(uniforms.uSize, size);
        gl.uniform1f(uniforms.uCamera, object.camera);
        gl.uniform1f(uniforms.uReach, object.reach);
        gl.uniform2f(uniforms.uOffset, x, -y);

        Object.values(object.parts).forEach((part) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer);
          attributes.forEach(([location, count, offset]) => {
            gl.vertexAttribPointer(location, count, gl.FLOAT, false, 32, offset);
          });
          gl.bindTexture(gl.TEXTURE_2D, part.texture);
          gl.uniform1f(uniforms.uHasTexture, part.texture ? 1 : 0);
          gl.uniform3fv(uniforms.uColor, part.color);
          gl.uniform1f(uniforms.uGloss, part.gloss);
          gl.uniform1f(uniforms.uMirror, part.mirror ? 1 : 0);
          gl.uniform1f(uniforms.uSheen, part.sheen);
          gl.drawArrays(gl.TRIANGLES, 0, part.count);
        });
      });
    }

    function clear() {
      [...objects.keys()].forEach(removeObject);
    }

    return { setObject, setColor, setPicture, removeObject, resize, draw, clear };
  }

  window.ShelfmarkCaseRenderer = {
    create,
    traceOutline,
    rectangleOutline,
    circleOutline,
  };
})();
