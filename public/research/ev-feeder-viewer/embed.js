// Portfolio embed: replaces drag-and-drop with a scenario picker that loads the bundled result
// CSVs. viewer.js is unchanged from the research repo; this only calls its parse/load functions.
(() => {
  const scenarios = [
    ["baseline", "No EVs (baseline)"],
    ["ev_10_evening", "10% of homes, evening charging"],
    ["ev_25_evening", "25% of homes, evening charging"],
    ["ev_50_evening", "50% of homes, evening charging"],
    ["ev_25_workplace", "25% of homes, workplace charging"],
    ["ev_25_offpeak", "25% of homes, off-peak charging"],
  ];

  async function load(id) {
    if (typeof stopPlaying === "function") stopPlaying();
    const get = (kind) => fetch(`data/${id}_pf_${kind}.csv`).then((r) => r.text());
    const [results, nodes] = await Promise.all([get("results"), get("nodes")]);
    const a = detectAndParseCsv(`${id}_pf_results.csv`, results);
    const b = detectAndParseCsv(`${id}_pf_nodes.csv`, nodes);
    if (a.error || b.error) return setStatus([a.error, b.error].filter(Boolean).join(" "));
    state.resultsByHour = a.data;
    state.resultsFileName = `${id}_pf_results.csv`;
    state.nodesByHour = b.data;
    state.nodesFileName = `${id}_pf_nodes.csv`;
    finishLoad([]);
    document.getElementById("scenarioLabel").textContent = scenarios.find((s) => s[0] === id)[1];
  }

  document.addEventListener("DOMContentLoaded", () => {
    const zone = document.getElementById("dropZone");
    const pick = document.createElement("select");
    pick.id = "scenarioPick";
    pick.setAttribute("aria-label", "Scenario");
    for (const [id, label] of scenarios) pick.add(new Option(label, id, false, id === "ev_50_evening"));
    pick.addEventListener("change", () => load(pick.value));
    zone.replaceWith(pick);
    const css = document.createElement("style");
    css.textContent =
      "#scenarioPick{font:inherit;font-size:13px;padding:6px 10px;border-radius:6px;background:var(--panel);color:inherit;border:1px solid #2a3440}#scenarioLabel{display:none}";
    document.head.append(css);
    load("ev_50_evening");
  });
})();
