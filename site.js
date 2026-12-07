function markThumbnail(strip, selected) {
  for (const button of strip.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button === selected));
  }
}

function bindThumbnailStrip(strip, onSelect) {
  const buttons = Array.from(strip.querySelectorAll("button"));
  strip.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    markThumbnail(strip, button);
    onSelect(button);
  });
  strip.addEventListener("keydown", (event) => {
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const last = buttons.length - 1;
    const nextIndex = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (nextIndex === undefined) return;
    event.preventDefault();
    const next = buttons[nextIndex];
    next.focus();
    next.click();
  });
}

const cameraImage = document.getElementById("camera-image");
const cameraCaption = document.getElementById("camera-caption");
bindThumbnailStrip(document.querySelector(".camera-strip"), (button) => {
  const camera = button.dataset.camera;
  cameraImage.src = button.querySelector("img").getAttribute("src");
  cameraImage.alt = `The recorded performer seen from synchronized camera ${camera}.`;
  cameraCaption.textContent = `Camera ${camera}`;
});

const activityStrip = document.querySelector(".activity-strip");
const comparisonGrid = document.getElementById("comparison-grid");
const comparisonImages = Array.from(comparisonGrid.querySelectorAll("[data-view]"));
const baselineSelect = document.getElementById("comparisonBaselineSelection");
const baselineName = document.getElementById("baseline-name");
const baselineInput = document.getElementById("baseline-input");
const activityLabel = document.getElementById("activity-label");
const comparisonMessage = document.getElementById("comparison-message");
let selectedActivity = activityStrip.querySelector('[aria-pressed="true"]');
let displayedActivity = selectedActivity;
let displayedBaseline = baselineSelect.value;
let revision = 0;

function updateBaselineOptions(activity) {
  const requiredBaseline = activity.dataset.baseline;
  for (const option of baselineSelect.options) {
    option.disabled = Boolean(requiredBaseline && option.value !== requiredBaseline);
  }
  if (requiredBaseline) baselineSelect.value = requiredBaseline;
}

async function updateComparison() {
  const request = ++revision;
  const button = selectedActivity;
  const name = button.getAttribute("aria-label");
  const method = baselineSelect.selectedOptions[0];
  const frames = comparisonImages.map((image) => {
    const view = image.dataset.view;
    const key = view === "baseline" ? method.value : view;
    const label = { reference: "Recorded RGB", m3: "CHARME4DGS (M3)", baseline: method.text }[view];
    return { image, src: `assets/${button.dataset.activity}-${key}.webp`, label: `${name} · ${label}` };
  });
  comparisonMessage.hidden = true;
  comparisonGrid.setAttribute("aria-busy", "true");
  try {
    // Stage the new set so a slow image cannot leave two activities side by side.
    await Promise.all(frames.map(({ image, src }) => {
      if (image.getAttribute("src") === src) return;
      const preload = new Image();
      preload.src = src;
      return preload.decode();
    }));
    if (request !== revision) return;
    for (const { image, src, label } of frames) {
      image.src = src;
      image.alt = label;
      const link = image.closest("a");
      link.href = src;
      link.dataset.enlarge = label;
      link.setAttribute("aria-label", `Enlarge ${label}`);
    }
    baselineName.textContent = method.text;
    baselineInput.textContent = method.dataset.input;
    displayedActivity = button;
    displayedBaseline = method.value;
    activityLabel.textContent = `${name}. Baseline ${method.text}.`;
  } catch {
    if (request !== revision) return;
    selectedActivity = displayedActivity;
    markThumbnail(activityStrip, displayedActivity);
    updateBaselineOptions(displayedActivity);
    baselineSelect.value = displayedBaseline;
    comparisonMessage.hidden = false;
  } finally {
    if (request === revision) comparisonGrid.removeAttribute("aria-busy");
  }
}

bindThumbnailStrip(activityStrip, (button) => {
  selectedActivity = button;
  updateBaselineOptions(button);
  updateComparison();
});
baselineSelect.addEventListener("change", updateComparison);

const figureDialog = document.getElementById("figure-dialog");
if (typeof figureDialog.showModal === "function") {
  const figureTitle = document.getElementById("figure-dialog-title");
  const enlargedFigure = document.getElementById("enlarged-figure");
  for (const trigger of document.querySelectorAll("[data-enlarge]")) {
    trigger.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const figure = trigger.closest("figure");
      figureTitle.textContent = trigger.dataset.enlarge;
      enlargedFigure.alt = figure?.querySelector("img")?.alt || trigger.dataset.enlarge;
      enlargedFigure.src = trigger.href;
      figureDialog.showModal();
    });
  }
  document.getElementById("close-figure").addEventListener("click", () => figureDialog.close());
  figureDialog.addEventListener("click", (event) => {
    if (event.target === figureDialog) figureDialog.close();
  });
}

const copyButton = document.getElementById("copy-bibtex");
const copyStatus = document.getElementById("copy-status");
const bibtex = document.getElementById("bibtex");
copyButton.hidden = false;

copyButton.addEventListener("click", async () => {
  let copied = false;
  try {
    await navigator.clipboard.writeText(bibtex.textContent.trim());
    copied = true;
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(bibtex);
    selection.removeAllRanges();
    selection.addRange(range);
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    if (copied) selection.removeAllRanges();
  }
  copyButton.textContent = copied ? "Copied" : "Text selected";
  copyStatus.textContent = copied ? "BibTeX copied." : "Use your keyboard to copy the selected BibTeX.";
});

const settings = window.CHARME4D ?? {};
const resourceLinks = document.querySelectorAll("[data-resource]");
const resourceStatus = document.getElementById("resource-status");
const pendingResources = [];
for (const link of resourceLinks) {
  const url = settings.resources?.[link.dataset.resource];
  if (typeof url === "string" && url.trim()) {
    link.href = url.trim();
    link.removeAttribute("aria-disabled");
  } else {
    const name = link.textContent.trim();
    link.title = `${name} link pending`;
    pendingResources.push(name);
  }
}
if (pendingResources.length === 0) {
  resourceStatus.hidden = true;
} else if (pendingResources.length < resourceLinks.length) {
  const names = new Intl.ListFormat("en", { style: "long" }).format(pendingResources);
  resourceStatus.textContent = `Awaiting links for ${names}.`;
}

const overview = document.getElementById("overview-video");
const overviewToggle = document.getElementById("overview-toggle");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
let overviewInView = false;
let wantsOverview = !motionPreference.matches;

function updateOverviewButton() {
  const playing = !overview.paused;
  const label = playing ? "Pause" : "Play";
  overviewToggle.dataset.playing = String(playing);
  overviewToggle.setAttribute("aria-label", label + " overview video");
  overviewToggle.firstElementChild.textContent = label;
}

function updateOverviewPlayback() {
  if (!wantsOverview || !overviewInView || document.hidden) {
    overview.pause();
    return;
  }
  overview.play().catch(updateOverviewButton);
}

overview.controls = false;
overviewToggle.hidden = false;
overviewToggle.addEventListener("click", () => {
  wantsOverview = overview.paused;
  updateOverviewPlayback();
});
overview.addEventListener("play", updateOverviewButton);
overview.addEventListener("pause", updateOverviewButton);
overview.addEventListener("error", () => { overviewToggle.hidden = true; });
motionPreference.addEventListener("change", () => {
  wantsOverview = !motionPreference.matches;
  updateOverviewPlayback();
});
document.addEventListener("visibilitychange", updateOverviewPlayback);
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(([entry]) => {
    overviewInView = entry.isIntersecting && entry.intersectionRatio >= .15;
    updateOverviewPlayback();
  }, { threshold: [0, .15] });
  observer.observe(overview);
} else {
  overviewInView = true;
  updateOverviewPlayback();
}

const filmSection = document.getElementById("films");
const filmPicker = filmSection.querySelector(".film-picker");
const filmPlayer = document.getElementById("research-video");
const filmError = filmSection.querySelector(".film-error");
const films = Object.entries(settings.videos || {}).filter(([, film]) => film.src?.trim());
let activeFilm = "";
let filmInView = false;
let orbitAutoplayPending = false;

function updateOrbitPlayback() {
  if (activeFilm !== "orbit") return;
  if (!filmInView || document.hidden) {
    if (!filmPlayer.paused) {
      orbitAutoplayPending = true;
      filmPlayer.pause();
    }
    return;
  }
  if (!motionPreference.matches && orbitAutoplayPending) {
    orbitAutoplayPending = false;
    // Native controls remain available if the browser blocks muted playback.
    filmPlayer.play().catch(() => {});
  }
}

if ("IntersectionObserver" in window) {
  const filmObserver = new IntersectionObserver(([entry]) => {
    filmInView = entry.isIntersecting && entry.intersectionRatio >= .25;
    updateOrbitPlayback();
  }, { threshold: [0, .25] });
  filmObserver.observe(filmPlayer);
}
document.addEventListener("visibilitychange", updateOrbitPlayback);
motionPreference.addEventListener("change", () => {
  if (activeFilm !== "orbit") return;
  if (motionPreference.matches) filmPlayer.pause();
  orbitAutoplayPending = !filmPlayer.ended;
  updateOrbitPlayback();
});

function selectFilm(key) {
  const entry = films.find(([id]) => id === key);
  if (!entry || activeFilm === key) return;
  activeFilm = key;
  filmPlayer.dataset.film = key;
  const film = entry[1];
  filmPlayer.pause();
  filmPlayer.replaceChildren();
  filmError.hidden = true;
  filmPlayer.poster = film.poster || "";
  if (film.captions) {
    const track = document.createElement("track");
    Object.assign(track, { kind: "captions", srclang: "en", label: "English", src: film.captions });
    filmPlayer.append(track);
  }
  filmPlayer.setAttribute("aria-label", film.title || film.label);
  filmPlayer.muted = key === "orbit";
  filmPlayer.src = film.src;
  orbitAutoplayPending = key === "orbit";
  updateOrbitPlayback();
  for (const button of filmPicker.children) {
    button.setAttribute("aria-pressed", String(button.dataset.film === key));
  }
}

for (const [key, film] of films) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.film = key;
  if (film.poster) {
    const thumbnail = document.createElement("img");
    thumbnail.src = film.poster;
    thumbnail.alt = "";
    thumbnail.loading = "lazy";
    button.append(thumbnail);
  }
  button.append(document.createTextNode(film.label));
  button.setAttribute("aria-controls", "research-video");
  button.addEventListener("click", () => selectFilm(key));
  filmPicker.append(button);
}
filmPlayer.addEventListener("error", () => { filmError.hidden = false; });

function showFilmFromHash() {
  const key = location.hash.replace("#video-", "");
  if (!films.some(([id]) => id === key)) return;
  selectFilm(key);
  filmSection.scrollIntoView({ behavior: "instant" });
}
if (films.length) {
  showFilmFromHash();
  if (!activeFilm) selectFilm(films.some(([key]) => key === "orbit") ? "orbit" : films[0][0]);
  window.addEventListener("hashchange", showFilmFromHash);
} else {
  filmSection.hidden = true;
}
