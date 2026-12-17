const W = 1200;
const H = 800;
const C = {
  ink: "#182C26", muted: "#52655C", border: "#DCE4DA", paper: "#FFFFFF",
  canvas: "#F4F6F1", forest: "#17493A", deep: "#173B30", mint: "#E5EFE3",
  lime: "#E2F0B0", pale: "#C9DBCE", sand: "#F5EDDF", amber: "#75491F",
};

const paths = {
  mountain: "M2 19 9 6l4 7 3-4 6 10H2Z M7 11l2 2 2-2",
  calendar: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18",
  list: "M8 5h13M8 12h13M8 19h13M3 5h1m-1 7h1m-1 7h1",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2",
  copy: "M8 8h12v12H8z M16 8V4H4v12h4",
  food: "M4 3v6a3 3 0 0 0 6 0V3M7 3v18m13 0V3c-3 1-5 4-5 8v3h5",
  plus: "M12 5v14M5 12h14",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  diagonal: "M6 18 18 6M8 6h10v10",
  back: "M20 12H5m6-6-6 6 6 6",
  key: "M14 8a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0Zm1 3L4 22m2-2-3-3m6 0-3-3",
};

const tools = {
  reserve: ["Nuova prenotazione", "Prenota un tavolo per un ospite", "plus"],
  bookings: ["Prenotazioni", "Consulta le richieste dei tuoi ospiti", "list"],
  slots: ["Fasce orarie", "Imposta orari, tavoli e capienza", "clock"],
  copy: ["Copia settimana", "Riutilizza una pianificazione", "copy"],
  menus: ["Menu", "Aggiorna i menu dei servizi", "food"],
  account: ["Account", "Gestisci la password del tuo account", "key"],
  occupancy: ["Vedi occupazione", "Consulta i posti prenotati e disponibili", "calendar"],
};

const services = [
  { time: "12:00", title: "Pranzo", seats: 24, capacity: 32, status: "8 posti liberi" },
  { time: "13:30", title: "Pranzo", seats: 12, capacity: 32, status: "20 posti liberi" },
  { time: "19:00", title: "Cena", seats: 10, capacity: 32, status: "22 posti liberi" },
];

function screen(key, name, background = C.canvas) {
  return {
    key, name, background, layers: [], links: [],
    box(x, y, w, h, fill, r = 0, stroke) { this.layers.push({ type: "box", x, y, w, h, fill, r, stroke }); },
    text(x, y, value, size = 14, weight = "Medium", fill = C.ink) {
      this.layers.push({ type: "text", x, y, value, size, weight, fill });
    },
    icon(x, y, name, fill = C.forest, size = 22) {
      this.layers.push({ type: "icon", x, y, name, fill, size });
    },
    link(x, y, w, h, target, label = tools[target]?.[0]) { this.links.push({ x, y, w, h, target, label }); },
  };
}

function brand(s, x, y) {
  s.box(x, y, 42, 42, C.forest, 12);
  s.icon(x + 9, y + 9, "mountain", C.paper, 24);
  s.text(x + 54, y + 1, "Mountain Hut", 17, "Bold");
  s.text(x + 54, y + 24, "Area dipendenti", 11, "Medium", C.muted);
}

function profile(s, x, y) {
  s.box(x, y, 34, 34, C.mint, 17);
  s.text(x + 9, y + 9, "AN", 12, "Bold", C.forest);
  s.text(x + 43, y + 1, "Anna Neri", 13, "Bold");
  s.text(x + 43, y + 19, "Dipendente", 11, "Medium", C.muted);
  s.link(x, y, 116, 35, "account");
}

function reservationAction(s, x, y, w) {
  s.box(x, y, w, 46, C.lime, 10);
  s.icon(x + 13, y + 13, tools.reserve[2], C.deep, 20);
  s.text(x + 41, y + 13, tools.reserve[0], 14, "Bold", C.deep);
  s.link(x, y, w, 46, "reserve");
}

function header(s) {
  s.box(0, 0, W, 76, C.paper);
  s.box(0, 75, W, 1, C.border);
  brand(s, 40, 17);
  profile(s, 1039, 21);
}

function homepage() {
  const s = screen("home", "Homepage dipendente · Accessi rapidi", "#F5F5EF");
  header(s);
  s.box(40, 105, 1120, 222, C.deep, 20);
  s.text(69, 134, "Mercoledì 15 luglio 2026", 13, "Semi Bold", C.pale);
  s.text(69, 161, "Ciao, Anna", 48, "Bold", C.paper);
  s.text(70, 235, "Prenota un tavolo per un ospite", 17, "Medium", C.pale);
  reservationAction(s, 70, 266, 205);
  s.box(790, 131, 344, 169, "#2B5244", 14);
  s.icon(812, 154, "calendar", C.lime);
  s.text(844, 154, "Prossimo servizio", 13, "Bold", C.pale);
  s.text(812, 183, "12:00 · Pranzo", 29, "Bold", C.paper);
  s.text(814, 228, "8 posti liberi su 32", 14, "Medium", C.pale);
  s.text(814, 263, "Vedi occupazione", 13, "Bold", C.lime);
  s.icon(1077, 260, "arrow", C.lime);
  s.link(790, 131, 344, 169, "occupancy");

  s.text(40, 366, "Strumenti del rifugio", 26, "Bold");
  const cards = [
    ["bookings", "Ospiti", C.mint, C.forest],
    ["slots", "Pianificazione", "#E8ECDD", C.forest],
    ["copy", "Pianificazione", "#E8ECDD", C.forest],
    ["menus", "Cucina", C.sand, C.amber],
  ];
  cards.forEach(([target, category, background, ink], index) => {
    const x = 40 + (index % 2) * 568;
    const y = 411 + Math.floor(index / 2) * 161;
    const [title, description, icon] = tools[target];
    s.box(x, y, 552, 145, C.paper, 15, C.border);
    s.box(x + 20, y + 20, 46, 46, background, 11);
    s.icon(x + 32, y + 32, icon, ink);
    s.text(x + 82, y + 20, category, 12, "Semi Bold", C.muted);
    s.text(x + 82, y + 43, title, 23, "Bold");
    s.text(x + 82, y + 83, description, 14, "Medium", C.muted);
    s.icon(x + 507, y + 27, "diagonal", C.forest, 21);
    s.link(x, y, 552, 145, target);
  });
  return s;
}

function destination(key, title, subtitle) {
  const s = screen(key, title);
  s.box(0, 0, W, 76, C.paper);
  s.box(0, 75, W, 1, C.border);
  brand(s, 40, 17);
  s.icon(42, 113, "back", C.forest, 18);
  s.text(67, 111, "Torna alla home", 14, "Bold", C.forest);
  s.link(35, 101, 173, 40, "back", "Torna alla home");
  s.text(40, 164, title, 42, "Bold");
  s.text(42, 226, subtitle, 15, "Medium", C.muted);
  return s;
}

function listPanel(s, columns, rows, endNote) {
  const x = 40;
  const y = 276;
  const width = 1120;
  const height = 66 + rows.length * 69 + (endNote ? 47 : 12);
  s.box(x, y, width, height, C.paper, 16, C.border);
  s.box(60, y + 20, 1080, 40, C.mint, 8);
  columns.forEach(([label, left]) => s.text(left, y + 30, label, 13, "Bold", C.forest));
  rows.forEach((row, index) => {
    const top = y + 72 + index * 69;
    row.forEach((value, col) => s.text(columns[col][1], top + 16, value, 15, col === 0 ? "Bold" : "Medium"));
    s.box(62, top + 53, 1076, 1, C.border);
  });
  if (endNote) s.text(76, y + height - 31, endNote, 12, "Medium", C.muted);
}

function detail(key, subtitle, columns, rows, note) {
  const s = destination(key, tools[key][0], subtitle);
  listPanel(s, columns, rows, note);
  return s;
}

function designs() {
  return [
    homepage(),
    detail("reserve", "Passaggio 1 di 3 · Identifica l’ospite",
      [["Cerca un ospite", 80], ["Nuovo ospite", 650]],
      [["Nome, cognome o email", "Crea un account per l’ospite"]],
      "Passaggi successivi · Scegli una fascia e controlla la prenotazione"),
    detail("bookings", "Mercoledì 15 luglio 2026 · 14 prenotazioni confermate",
      [["Ospite", 80], ["Fascia", 450], ["Persone", 680], ["Stato", 920]],
      [["Paolo Gallo", "12:00", "4", "Confermata"], ["Elena Riva", "13:30", "3", "Confermata"],
        ["Luca Moretti", "19:00", "2", "Confermata"]], "Estratto con dati di esempio"),
    detail("occupancy", "Mercoledì 15 luglio 2026 · 46 posti prenotati su 96",
      [["Orario", 80], ["Servizio", 300], ["Posti prenotati", 550], ["Disponibilità", 850]],
      services.map((service) => [service.time, service.title, `${service.seats} / ${service.capacity}`, service.status])),
    detail("slots", "Mercoledì 15 luglio 2026 · Programmazione del servizio",
      [["Orario", 80], ["Servizio", 390], ["Capienza", 750]],
      services.map((service) => [service.time, service.title, `${service.capacity} posti`])),
    detail("copy", "Ripeti gli orari, i tavoli e la capienza di una settimana",
      [["Settimana di origine", 80], ["Settimana di destinazione", 650]],
      [["13–19 luglio 2026", "20–26 luglio 2026"]],
      "Passaggio successivo · Controlla l’anteprima della copia"),
    detail("menus", "Mercoledì 15 luglio 2026 · Menu associati alle fasce",
      [["Fascia oraria", 80], ["Menu", 390], ["Stato", 920]],
      [["12:00 · Pranzo", "Polenta e funghi", "Configurato"], ["13:30 · Pranzo", "Polenta e funghi", "Configurato"],
        ["19:00 · Cena", "Zuppa d’orzo", "Configurato"]]),
    detail("account", "Anna Neri · Dipendente",
      [["Impostazioni", 80]], [["Cambia password"]]),
  ];
}

function solid(hex, opacity = 1) {
  const parse = (offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return { type: "SOLID", color: { r: parse(1), g: parse(3), b: parse(5) }, opacity };
}

function glyph(name, fill) {
  return `<path d="${paths[name]}" fill="none" stroke="${fill}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function drawLayer(frame, layer) {
  let node;
  switch (layer.type) {
    case "box":
      node = figma.createRectangle();
      node.resize(layer.w, layer.h);
      node.cornerRadius = layer.r;
      node.fills = [solid(layer.fill)];
      if (layer.stroke) node.strokes = [solid(layer.stroke)];
      node.name = layer.h <= 2 ? "Separatore" : "Superficie";
      break;
    case "text":
      node = figma.createText();
      node.fontName = { family: "Inter", style: layer.weight };
      node.fontSize = layer.size;
      node.characters = layer.value;
      node.fills = [solid(layer.fill)];
      break;
    case "icon":
      node = figma.createNodeFromSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${layer.size}" height="${layer.size}" viewBox="0 0 24 24">${glyph(layer.name, layer.fill)}</svg>`);
      node.name = layer.name;
      break;
  }
  frame.appendChild(node);
  node.x = layer.x;
  node.y = layer.y;
}

async function buildPrototype() {
  const page = figma.currentPage;
  const startingPoints = page.flowStartingPoints;
  const marker = "mountain-hut-mh-321-final";
  const existing = page.children.filter((node) => node.getPluginData(marker));
  if (existing.length) {
    figma.viewport.scrollAndZoomIntoView(existing.filter((node) => node.getPluginData(marker) === "home"));
    figma.closePlugin("Il prototipo MH-321 è già in questa pagina.");
    return;
  }

  const frames = new Map();
  try {
    await Promise.all(["Medium", "Semi Bold", "Bold"].map((style) => figma.loadFontAsync({ family: "Inter", style })));
    const origin = page.children.reduce((right, node) => {
      const bounds = node.absoluteBoundingBox;
      return bounds ? Math.max(right, bounds.x + bounds.width + 140) : right;
    }, 0);
    const screens = designs();
    screens.forEach((design, index) => {
      const frame = figma.createFrame();
      frames.set(design.key, frame);
      frame.name = `MH-321 · ${design.name}`;
      frame.setPluginData(marker, design.key);
      frame.resize(W, H);
      frame.x = origin + (index % 3) * (W + 80);
      frame.y = Math.floor(index / 3) * (H + 110);
      frame.fills = [solid(design.background)];
      design.layers.forEach((layer) => drawLayer(frame, layer));
    });

    for (const design of screens) {
      const frame = frames.get(design.key);
      for (const link of design.links) {
        const hotspot = figma.createRectangle();
        frame.appendChild(hotspot);
        hotspot.name = link.label;
        hotspot.x = link.x;
        hotspot.y = link.y;
        hotspot.resize(link.w, link.h);
        hotspot.fills = [solid(C.deep, 0)];
        const action = link.target === "back"
          ? { type: "BACK" }
          : { type: "NODE", destinationId: frames.get(link.target).id, navigation: "NAVIGATE", transition: null, preserveScrollPosition: false };
        await hotspot.setReactionsAsync([{ trigger: { type: "ON_CLICK" }, actions: [action] }]);
      }
    }
    const home = frames.get("home");
    page.flowStartingPoints = [...startingPoints, { nodeId: home.id, name: home.name }];
    page.selection = [home];
    figma.viewport.scrollAndZoomIntoView([home]);
    figma.closePlugin("Prototipo MH-321 pronto in Presenta.");
  } catch (error) {
    page.flowStartingPoints = startingPoints;
    for (const frame of frames.values()) frame.remove();
    console.error(error);
    figma.closePlugin(`MH-321 · ${error.message}`);
  }
}

if (typeof figma !== "undefined") {
  void buildPrototype();
} else if (typeof module !== "undefined") {
  module.exports = { designs, glyph, W, H };
}
