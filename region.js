// Keep deep links and the browser's Back button working on this static site.
const home = document.querySelector(".region-home");
const main = document.querySelector("main");
const about = document.querySelector("#about");
const back = document.createElement("a");
back.className = "region-back";
back.textContent = "‹ Back to village";
back.href = home ? "#home" : "index.html";
main.before(back);
const pages = [...main.querySelectorAll(":scope > section")];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const portraitMap = matchMedia("(max-aspect-ratio: 1/1)");
const places = [...document.querySelectorAll(".place")];
const world = document.querySelector(".world-map");
const traveller = document.querySelector(".maker");
const message = document.querySelector(".message");
let lastPlace;
let travel;
let exitTimer;

function resetMap() {
  if (!home) return;
  clearTimeout(exitTimer);
  travel?.cancel();
  travel = null;
  traveller.classList.remove("walking");
  home.classList.remove("travelling", "leaving");
  lastPlace?.classList.remove("selected");
  showLine();
}

function showDestination(moveFocus = false) {
  const hash = location.hash.slice(1);
  if (modal?.classList.contains("is-open")) closeModal();
  resetMap();

  let destination;
  if (home || about) {
    destination = pages.find(page => page.id === hash) || home || about;
    for (const page of pages) page.hidden = page !== destination;
    // Keep the original supporting sections accessible from the village.
    if (destination.id === "skills") document.querySelector("#capabilities").hidden = false;
    if (destination.id === "projects") document.querySelector("#case-study").hidden = false;
  }

  const onMap = Boolean(home && destination === home);
  back.hidden = onMap;
  if (home) {
    document.title = onMap ? "E-Creates Village | Ethan’s engineering portfolio"
      : destination.querySelector("h2").textContent + " | E-Creates";
  }
  if (about) document.title = (destination === about ? "About" : "Contact") + " | E-Creates";
  if (moveFocus && destination) {
    const target = onMap ? lastPlace || places[0] : destination.querySelector("h1,h2");
    if (!onMap) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}

// Optional, locally synthesised confirmation sounds. No autoplay.
const sound = document.querySelector(".sound-toggle");
let audioContext;
if (window.AudioContext) {
  sound.hidden = false;
  function setSound(enabled) {
    sound.setAttribute("aria-pressed", enabled);
    sound.title = enabled ? "Turn off sound effects" : "Turn on sound effects";
  }
  try { setSound(localStorage.getItem("village-sound") === "on"); } catch {}
  sound.addEventListener("click", () => {
    const enabled = sound.getAttribute("aria-pressed") !== "true";
    setSound(enabled);
    try { localStorage.setItem("village-sound", enabled ? "on" : "off"); } catch {}
  });
  document.addEventListener("click", event => {
    if (!event.target.closest("a,button,.clickable") || sound.getAttribute("aria-pressed") !== "true") return;
    audioContext ??= new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume();
    const notes = event.target.closest(".place") ? [523, 659, 784] : [659, 880];
    notes.forEach((frequency, index) => {
      const time = audioContext.currentTime + .07 * index;
      const wave = audioContext.createOscillator();
      const volume = audioContext.createGain();
      wave.type = "triangle";
      wave.frequency.value = frequency;
      volume.gain.setValueAtTime(.08, time);
      volume.gain.exponentialRampToValueAtTime(.001, time + .12);
      wave.connect(volume).connect(audioContext.destination);
      wave.start(time);
      wave.stop(time + .13);
    });
  });
}

const lines = [
  ["Hey! I build robots and 3D prints.", "Pick a building to explore."],
  ["That little robot is Buddi.", "See how I built him in Projects."],
  ["Got an idea for a build?", "Send me a note at the post office."],
  ["Exploring with a keyboard?", "Use the arrows, then press Enter."]
];
let currentLine = 0;
function showLine(place) {
  if (!message) return;
  const [first, second] = place
    ? [place.textContent.trim(), place.dataset.hint]
    : lines[currentLine];
  message.replaceChildren(first, document.createElement("br"), second);
}
document.querySelector(".dialogue")?.addEventListener("click", () => {
  currentLine = (currentLine + 1) % lines.length;
  showLine();
});

// Waypoints correspond to the path junctions and front steps in each map.
const wideRoutes = [
  [[22.5,48],[22.5,39]],
  [[51,39]],
  [[77.2,48],[77.2,39]],
  [[36.6,48],[36.6,75],[24,75],[24,70]],
  [[36.6,48],[36.6,75],[50,75],[50,70]],
  [[63.4,48],[63.4,75],[77,75],[77,70]]
];
const tallRoutes = [
  [[28,35],[28,30]],
  [[73,35],[73,30]],
  [[50,54],[29,54],[29,49]],
  [[50,54],[74,54],[74,49]],
  [[50,74],[28,74],[28,70]],
  [[50,74],[74,74],[74,70]]
];

async function enterBuilding(place, index) {
  lastPlace = place;
  const route = (portraitMap.matches ? tallRoutes : wideRoutes)[index];
  const [doorX, doorY] = route[route.length - 1];
  world.style.setProperty("--door-x", doorX + "%");
  world.style.setProperty("--door-y", doorY + "%");
  home.classList.add("travelling");
  place.classList.add("selected");
  traveller.classList.add("walking");
  showLine(place);

  // Space keyframes by path length, so the last few steps don't slow to a crawl.
  const startX = traveller.offsetLeft;
  const startY = traveller.offsetTop;
  const frames = [];
  let distance = 0;
  let previousX = 0;
  let previousY = 0;
  for (const [x, y] of route) {
    const dx = x * world.clientWidth / 100 - startX;
    const dy = y * world.clientHeight / 100 - startY;
    const horizontal = Math.abs(dx - previousX) > Math.abs(dy - previousY);
    // Each segment has a single facing direction. Change it at the corner.
    const pose = {
      "--walk-row": horizontal ? "0%" : dy > previousY ? "50%" : "100%",
      "--facing": horizontal && dx < previousX ? "-1" : "1"
    };
    frames.push({ ...pose, transform: `translate(${previousX}px, ${previousY}px)`, offset: distance });
    distance += Math.hypot(dx - previousX, dy - previousY);
    frames.push({ ...pose, transform: `translate(${dx}px, ${dy}px)`, offset: distance });
    previousX = dx;
    previousY = dy;
  }
  for (const frame of frames) frame.offset /= distance;
  travel = traveller.animate(frames, {
    duration: 240 + route.length * 110, fill: "forwards"
  });
  try {
    await travel.finished;
  } catch {
    return; // A navigation or Escape cancelled the walk.
  }
  home.classList.add("leaving");
  exitTimer = setTimeout(() => location.assign(place.href), 260);
}

places.forEach((place, index) => {
  place.addEventListener("click", event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (reducedMotion.matches || !traveller.animate) {
      lastPlace = place;
      return;
    }
    event.preventDefault();
    if (!travel) enterBuilding(place, index);
  });
  for (const type of ["focus", "pointerenter"]) {
    place.addEventListener(type, () => { if (!travel) showLine(place); });
  }
  for (const type of ["blur", "pointerleave"]) {
    place.addEventListener(type, () => { if (!travel) showLine(); });
  }
});

document.addEventListener("keydown", event => {
  if (!home || home.hidden || navToggle.getAttribute("aria-expanded") === "true") return;
  if (event.key === "Escape") resetMap();
  if (travel || event.ctrlKey || event.altKey || event.metaKey) return;
  const columns = portraitMap.matches ? 2 : 3;
  const step = { ArrowDown: columns, ArrowUp: -columns, ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const position = places.indexOf(document.activeElement);
  const next = position < 0 ? 0 : (position + step + places.length) % places.length;
  places[next].focus({ preventScroll: true });
});

// A skip link should keep the current destination in the URL.
document.querySelector(".skip-link").addEventListener("click", event => {
  event.preventDefault();
  main.tabIndex = -1;
  main.focus();
});
window.addEventListener("hashchange", () => showDestination(true));
window.addEventListener("pageshow", event => {
  if (event.persisted) resetMap();
});
showDestination();
