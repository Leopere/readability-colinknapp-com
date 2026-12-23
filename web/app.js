const samples = {
  Simple: `The morning sun rose over the hills. A gentle breeze moved through the trees, and the lake was silent.

We followed the narrow trail down to the shore. A little wooden boat sat on the sand. We pushed it into the water and climbed in.

For a while, we just sat and watched the birds fly home.`,
  News: `The city opened a new public park on Monday after two years of construction along the river. The park has three miles of walking trails and a play space for children.

Local officials said the project will help more residents reach the water by bike or on foot. The city plans to add a bus stop near the entrance this September.`,
  Academic: `The relationship between urban vegetation and atmospheric temperature remains a central question in climate research.

Recent observations suggest that the distribution of trees across residential areas can influence local patterns of heat exposure. However, additional analysis is necessary to determine whether these effects persist across different geographic regions.`,
};
const byId = (id) => document.getElementById(id);
const input = byId("input");
const names = [
  "Flesch Reading Ease",
  "Flesch-Kincaid Grade",
  "Gunning Fog Index",
  "SMOG Index",
  "Coleman-Liau Index",
  "Automated Readability Index",
];
const labels = [
  "Words",
  "Sentences",
  "Syllables",
  "Complex words",
  "Letters & digits",
  "Total characters",
  "Paragraphs",
  "Words / sentence",
  "Syllables / word",
];
const cards = names.map((name, i) => {
  const card = document.createElement("article");
  card.innerHTML =
    "<h3>" +
    name +
    '</h3><div><b></b><span></span></div><div class="track"><i></i></div>';
  byId("scores").append(card);
  return card;
});
const stats = labels.map((label) => {
  const pair = document.createElement("div");
  pair.innerHTML = "<dt>" + label + "</dt><dd></dd>";
  byId("stats").append(pair);
  return pair.lastChild;
});
const buttons = document.querySelectorAll(".samples button");
const copyButton = byId("copy");
let report, timer;
function ease(n) {
  return n >= 90
    ? "Very easy"
    : n >= 80
      ? "Easy"
      : n >= 70
        ? "Fairly easy"
        : n >= 60
          ? "Standard"
          : n >= 50
            ? "Fairly hard"
            : n >= 30
              ? "Hard"
              : "Very hard";
}
function grade(n) {
  return n < 1
    ? "Kindergarten"
    : n < 6
      ? "Elementary"
      : n < 9
        ? "Middle school"
        : n < 13
          ? "High school"
          : n < 17
            ? "College"
            : "Graduate";
}
function update() {
  const text = input.value;
  const start = performance.now();
  const data = scan(text);
  const micros = Math.round((performance.now() - start) * 1000);
  byId("compute").textContent = micros
    ? micros + " µs"
    : "0 µs (below timer resolution)";
  const words = data[0];
  const seconds = Math.ceil(data[9]);
  byId("words").textContent = words + (words === 1 ? " word" : " words");
  byId("time").textContent =
    (seconds < 60 ? seconds + " sec" : Math.ceil(seconds / 60) + " min") +
    " read";
  buttons.forEach((button) =>
    button.setAttribute("aria-pressed", samples[button.textContent] === text),
  );
  const lines = [];
  cards.forEach((card, i) => {
    const n = data[10 + i];
    const value = words ? n.toFixed(1) : "—";
    const note = !words
      ? "Awaiting text"
      : i === 0
        ? ease(n)
        : grade(n) + (i === 3 && data[1] < 30 ? "*" : "");
    card.querySelector("b").textContent = value;
    card.querySelector("span").textContent = note;
    const difficulty = Math.max(0, Math.min(100, i ? (n * 100) / 18 : 100 - n));
    card.style.setProperty("--position", difficulty + "%");
    card.style.setProperty(
      "--color",
      difficulty < 35 ? "#19735b" : difficulty < 65 ? "#946016" : "#ae4936",
    );
    card.querySelector("i").hidden = !words;
    lines.push(names[i] + ": " + value + " (" + note + ")");
  });
  stats.forEach((el, i) => {
    el.textContent = i < 7 ? data[i] : data[i].toFixed(2);
    lines.push(labels[i] + ": " + el.textContent);
  });
  report = [...lines, byId("time").textContent, byId("guide").textContent].join(
    "\n",
  );
  copyButton.disabled = !words;
  copyButton.querySelector("span").textContent = "Copy results";
  byId("clear").disabled = !text;
}
buttons.forEach(
  (button) =>
    (button.onclick = () => {
      input.value = samples[button.textContent];
      update();
    }),
);
byId("clear").onclick = () => {
  input.value = "";
  update();
  input.focus();
};
copyButton.onclick = async () => {
  clearTimeout(timer);
  try {
    await navigator.clipboard.writeText(report);
    copyButton.querySelector("span").textContent = "Copied!";
  } catch {
    window.prompt("Copy results manually", report);
  }
  timer = setTimeout(
    () => (copyButton.querySelector("span").textContent = "Copy results"),
    1800,
  );
};
input.oninput = update;
input.value = samples.Simple;
update();
