// Schéma d'un automate en vue éclatée : un module d'entrée et un fil par variable.
// Utilisé par le tableau de bord (avec valeurs) et la page de connexion (sans).
const DRAWING_MAX_CALLOUTS = 6;

(function () {
  const WIDTH = 640;
  const TOP = 92; // haut et bas de l'automate
  const BOTTOM = 208;
  const MODULE_WIDTH = 32;
  const MIN_MODULES = 4;
  const DEPTH = 12;

  // Positions des étiquettes d'une rangée de 1, 2 ou 3 variables
  const SLOTS = [[], ["middle"], ["start", "end"], ["start", "middle", "end"]];

  function svg(tag, attributes = {}, ...children) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
    element.append(...children);
    return element;
  }

  const rect = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
  const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

  function outline(left, modulesLeft, right, count) {
    const cpu = left + 36;
    const top = TOP - DEPTH;
    const edges = [cpu, modulesLeft, ...Array.from({ length: count - 1 }, (_, i) => modulesLeft + (i + 1) * MODULE_WIDTH)];
    const parts = [
      // Rail DIN
      `M${left - 46} 144H${left}M${left - 46} 154H${left}M${right + DEPTH} 144h34M${right + DEPTH} 154h34`,
      // Boîtier et profondeur
      rect(left, TOP, right - left, BOTTOM - TOP),
      `M${left} ${TOP}l${DEPTH} ${-DEPTH}H${right + DEPTH}L${right} ${TOP}M${right + DEPTH} ${top}V${BOTTOM - DEPTH}L${right} ${BOTTOM}`,
      ...edges.map((x) => `M${x} ${TOP}V${BOTTOM}M${x} ${TOP}l${DEPTH} ${-DEPTH}`),
      // Alimentation
      rect(left + 8, TOP + 12, 20, 20),
      `M${left + 10} ${TOP + 44}h16M${left + 10} ${TOP + 51}h16M${left + 10} ${TOP + 58}h16`,
      `M${left + 10} ${TOP + 86}a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M${left + 18} ${TOP + 80}v6`,
      // Unité centrale : afficheur, deux ports, aérations
      rect(cpu + 8, TOP + 10, 42, 26),
      `M${cpu + 14} ${TOP + 18}h30M${cpu + 14} ${TOP + 26}h20`,
      rect(cpu + 8, TOP + 46, 18, 14),
      rect(cpu + 32, TOP + 46, 18, 14),
      rect(cpu + 8, TOP + 72, 42, 32),
      `M${cpu + 13} ${TOP + 80}h32M${cpu + 13} ${TOP + 88}h32M${cpu + 13} ${TOP + 96}h32`,
    ];
    for (let i = 0; i < count; i++) {
      const x = modulesLeft + i * MODULE_WIDTH;
      parts.push(rect(x + 6, TOP + 10, 20, 12), rect(x + 6, TOP + 32, 20, 72), `M${x + 16} ${TOP + 32}v72`);
      for (let y = TOP + 44; y < TOP + 104; y += 12) parts.push(`M${x + 6} ${y}h20`);
    }
    return svg("path", { class: "outline", d: parts.join("") });
  }

  // callout : { name, value, state } ; le texte complet reste dans l'info-bulle
  function drawCallout({ name, value, state }, anchor, moduleX, above) {
    const labelX = { start: 4, middle: moduleX, end: WIDTH - 4 }[anchor];
    const wireX = { start: 40, middle: moduleX, end: WIDTH - 40 }[anchor];
    const terminalY = above ? TOP + 16 : BOTTOM - 12;
    const bendY = above ? 66 : 234;
    const endY = above ? 56 : 244;
    const nameY = above ? 18 : 262;

    const group = svg(
      "g",
      { "data-state": state },
      svg("title", {}, `${name} : ${value}`),
      svg("path", { class: "wire", d: `M${moduleX} ${terminalY}V${bendY}H${wireX}V${endY}` }),
      // Carré en alarme ou en défaut, rond sinon : lisible sans la couleur
      ["alarm", "fault"].includes(state)
        ? svg("rect", { class: "terminal", x: moduleX - 4.5, y: terminalY - 4.5, width: 9, height: 9 })
        : svg("circle", { class: "terminal", cx: moduleX, cy: terminalY, r: 4 }),
      svg("text", { class: "callout-name", x: labelX, y: nameY, "text-anchor": anchor }, shorten(name, 24)),
      svg("text", { class: "callout-value", x: labelX, y: nameY + 26, "text-anchor": anchor }, shorten(value, 14)),
    );
    return group;
  }

  window.drawPlc = function drawPlc(target, callouts = []) {
    const shown = callouts.slice(0, DRAWING_MAX_CALLOUTS);
    const count = Math.max(MIN_MODULES, shown.length);
    const modulesWidth = count * MODULE_WIDTH;
    // Modules légèrement à droite du centre : l'ensemble automate + unité centrale reste équilibré
    const modulesLeft = WIDTH / 2 - modulesWidth / 2 + 36;
    const left = modulesLeft - 94;
    const right = modulesLeft + modulesWidth;

    // Une variable sur deux au-dessus, l'autre en dessous : les fils ne se croisent jamais
    const rows = [shown.filter((_, i) => i % 2 === 0), shown.filter((_, i) => i % 2 === 1)];
    const step = shown.length > 1 ? (count - 1) / (shown.length - 1) : 0;

    target.setAttribute("viewBox", shown.length ? `0 0 ${WIDTH} ${rows[1].length ? 296 : 222}` : `${left - 50} 70 ${right - left + 110} 148`);
    target.replaceChildren(
      outline(left, modulesLeft, right, count),
      ...rows.flatMap((row, rowIndex) =>
        row.map((callout, i) => {
          const order = i * 2 + rowIndex;
          const moduleX = modulesLeft + Math.round(order * step) * MODULE_WIDTH + MODULE_WIDTH / 2;
          return drawCallout(callout, SLOTS[row.length][i], moduleX, rowIndex === 0);
        }),
      ),
    );
  };
})();
