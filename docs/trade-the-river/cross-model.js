(() => {
  const data = window.TTR_CROSS_MODEL;
  if (!data) return;

  const node = (id) => document.getElementById(id);
  const families = { haiku: "Haiku", sonnet: "Sonnet", opus: "Opus" };
  const efforts = { medium: "Medium", high: "High", xhigh: "Extra High", max: "Max" };
  const entriesInOrder = ["script", ...Object.keys(families).flatMap((family) =>
    Object.keys(efforts).map((effort) => `${family}-${effort}`))];
  const tracks = { make: "Make a quote", take: "Take a quote", tape: "Respond with tape", "show tape": "Reveal earlier tape" };
  const stageNames = {
    calibration: "Calibration",
    "batch-bridge": "Batch calibration",
    anchor: "Original deals · default efforts",
    "effort-make": "Original quotes · alternate efforts",
    "effort-rest": "Original responses · alternate efforts",
    signal: "Disclosed bid rules",
    "signal-effort": "Disclosed bid rules · alternate efforts",
    "mixed-signal": "Uncertain bid sources",
    "mixed-upper-signal": "Uncertain bid sources · Max efforts",
    valuation: "Visible-card calculator",
    "replication-make": "Fresh quotes",
    "replication-rest": "Fresh responses",
    "xhigh-make": "Original quotes · Extra High",
    "max-make": "Original quotes · Max",
    "replication-upper": "Fresh quotes · Max",
    "replication-extra": "Fresh quotes · Extra High",
    "live-demand": "Live responses to frozen quotes",
    "live-demand-opus": "Opus responses to frozen quotes",
  };
  const usd = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD",
  });
  const usdPerCall = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: 4,
  });

  function label(entry) {
    if (entry === "script") return "Scripted bot";
    const [family, effort] = entry.split("-");
    return `${families[family]} ${efforts[effort]}`;
  }

  function el(tag, className, text) {
    const result = document.createElement(tag);
    result.className = className;
    if (text !== undefined) result.textContent = text;
    return result;
  }

  function cents(n, signed = false) {
    const rounded = Math.abs(n).toFixed(0 < Math.abs(n) && Math.abs(n) < 0.01 ? 3 : 2);
    const prefix = Number(rounded) === 0 ? "" : n < 0 ? "−" : signed && n > 0 ? "+" : "";
    return `${prefix}${rounded}¢`;
  }

  function point(r, name, flip = false) {
    const interval = r.cluster_percentile_95;
    return {
      name, n: r.deals, mean: flip ? -r.mean : r.mean,
      ci: interval && (flip ? [-interval[1], -interval[0]] : interval),
    };
  }

  function estimate(r) {
    const range = r.ci ? r.ci.map((v) => cents(v, true)).join(" to ") : null;
    return range ? `${cents(r.mean, true)} (${range})` : cents(r.mean, true);
  }

  function contrast(cohort, reference, comparison) {
    const row = data.paired.find((r) =>
      r.cohort === cohort && r.track === "make" && r.treatment === "model" &&
      ((r.reference === reference && r.comparison === comparison) ||
        (r.reference === comparison && r.comparison === reference)));
    return row && point(row, label(comparison), row.comparison !== comparison);
  }

  function forest(target, rows, unit) {
    if (!rows.length) {
      target.replaceChildren(el("p", "research-note", "No complete pairs for this comparison."));
      return;
    }
    const peak = Math.max(0.1, ...rows.flatMap((r) => [r.mean, ...(r.ci || [])]).map(Math.abs));
    const bound = peak <= 1 ? Math.ceil(peak * 10) / 10 : Math.ceil(peak);
    const x = (n) => 50 + n * 50 / bound;
    const axis = el("div", "forest-axis");
    axis.setAttribute("aria-hidden", "true");
    const ticks = el("div", "");
    ticks.append(el("span", "", `−${bound}¢`), el("span", "", unit), el("span", "", `+${bound}¢`));
    axis.append(ticks);
    const list = rows.map((r) => {
      const row = el("div", "forest-row");
      const name = el("span", "forest-name", r.name);
      const track = el("div", "forest-track");
      track.setAttribute("aria-hidden", "true");
      const zero = el("span", "forest-zero");
      zero.style.left = "50%";
      track.append(zero);
      if (r.ci) {
        const range = el("span", "forest-range");
        range.style.left = `${x(r.ci[0])}%`;
        range.style.width = `${x(r.ci[1]) - x(r.ci[0])}%`;
        track.append(range);
      }
      const dot = el("span", "forest-dot");
      dot.style.left = `${x(r.mean)}%`;
      track.append(dot);
      const value = el("span", "forest-stat", cents(r.mean, true));
      const detail = r.ci ? r.ci.map((v) => cents(v, true)).join(" to ") : "Interval unavailable";
      value.append(el("small", "", `${detail} · ${r.n} deals`));
      row.append(name, track, value);
      return row;
    });
    target.replaceChildren(axis, ...list);
  }

  function optionList(target, pairs, fallback) {
    const previous = target.value;
    target.replaceChildren(...pairs.map(([value, name]) => new Option(name, value)));
    if (pairs.some(([value]) => value === previous)) target.value = previous;
    else if (pairs.some(([value]) => value === fallback)) target.value = fallback;
  }

  function table(target, rows) {
    target.replaceChildren(...rows.map(([name, ...values]) => {
      const row = el("tr", "");
      const title = el("th", "", name);
      title.scope = "row";
      row.append(title, ...values.map((value) => el("td", "", value)));
      return row;
    }));
  }

  const cohort = node("research-cohort");
  const track = node("research-track");
  const reference = node("research-reference");
  const scores = (c, t) => data.scores.filter((r) =>
    r.cohort === c && r.condition === "full" && (!t || r.track === t));
  const byEntry = (a, b) => entriesInOrder.indexOf(a.entry) - entriesInOrder.indexOf(b.entry);
  function apiPerQuote(cohort, entry) {
    const cost = data.maker_costs.find((c) => c.cohort === cohort && c.entry === entry);
    return cost?.valid ? usdPerCall.format(cost.cost_nanos / 1e9 / cost.valid) : "—";
  }

  function compare() {
    const pairs = data.paired.filter((r) => r.cohort === cohort.value);
    optionList(track, Object.entries(tracks).filter(([t]) =>
      t === "show tape" ? pairs.some((r) => r.treatment === t) : scores(cohort.value, t).length,
    ), "make");
    const reveal = track.value === "show tape";
    node("research-reference-label").hidden = reveal;
    const entries = scores(cohort.value, track.value).map((r) => [r.entry, label(r.entry)]);
    if (!reveal) optionList(reference, entries, "haiku-max");
    const rows = reveal
      ? pairs.filter((r) => r.treatment === "show tape")
        .map((r) => point(r, label(r.comparison)))
      : pairs.filter((r) => r.track === track.value && r.treatment === "model" &&
        [r.reference, r.comparison].includes(reference.value))
        .map((r) => r.reference === reference.value ?
          point(r, label(r.comparison)) : point(r, label(r.reference), true));
    rows.sort((a, b) => b.mean - a.mean);
    forest(node("research-chart"), rows, "0");
    const cohortLabel = cohort.selectedOptions[0]?.textContent || "";
    node("quote-cohort").textContent = cohortLabel;
    node("score-ledger-label").textContent = `${cohortLabel} · ${tracks[track.value]}`;
    table(node("score-ledger"), data.scores.filter((r) => r.cohort === cohort.value &&
      r.track === (reveal ? "tape" : track.value) && (reveal || r.condition === "full"))
      .sort(byEntry)
      .map((r) => [
        label(r.entry), r.condition === "withheld" ? "Hidden" : "Full view", r.deals,
        cents(r.trading_cents, true), cents(r.client_cents), cents(r.mean_cents, true),
        cents(r.realized_minus_expected_cents, true),
      ]));
    const tapeCounts = data.tape_disagreement.filter((r) =>
      r.cohort === cohort.value && ["haiku-max", "sonnet-high", "opus-medium"].includes(r.entry));
    node("tape-changes").hidden = !reveal || !tapeCounts.length;
    if (reveal && tapeCounts.length) {
      const items = tapeCounts.map((r) => `${label(r.entry)} on ${r.changed} of ${r.deals}`);
      node("tape-changes").textContent = `Revealing the tape changed the action for ${new Intl.ListFormat("en").format(items)} deals.`;
    }
    const quotes = scores(cohort.value, "make").sort(byEntry);
    table(node("quote-diagnostics"), quotes.map((r) => [
      label(r.entry), r.deals, r.median_spread === null ? "—" : `${r.median_spread}¢`,
      `${r.losing_fills} of ${r.fills}`, cents(r.fill_cents_per_quote, true),
      cents(r.client_cents), cents(r.mean_cents, true), apiPerQuote(r.cohort, r.entry),
    ]));
    table(node("quote-shape"), quotes.map((r) => [
      label(r.entry), `${r.two_sided_quotes} of ${r.deals}`,
      r.midpoint_mae_cents === null ? "—" : cents(r.midpoint_mae_cents),
      cents(r.won_fill_cents_per_quote, true), cents(r.lost_fill_cents_per_quote, true),
    ]));
    table(node("maker-breakdown"), data.maker_breakdown.filter((r) => r.cohort === cohort.value)
      .sort(byEntry).map((r) => [
        label(r.entry), r.parts.fills.deals,
        ...["fills", "other trades", "client bonus"].map((part) => estimate(point(r.parts[part], part))),
      ]));
    forest(node("surplus-chart"), data.response_sensitivity
      .filter((r) => r.cohort === cohort.value)
      .map((r) => point(r.surplus_gap, label(r.comparison))), "0");
  }

  const replication = scores("replication", "make");
  if (!replication.length) cohort.querySelector('[value="replication"]').disabled = true;
  else node("stat-holdout").textContent = Math.max(...replication.map((r) => r.deals));
  node("stat-spend").textContent = usd.format(data.spend_usd);
  if (data.lede) node("benchmark-finding").textContent = data.lede;
  node("research-checkpoint").hidden = !data.provisional;
  for (const control of [cohort, track, reference]) control.addEventListener("change", compare);
  compare();
  table(node("effort-gains"), ["benchmark", "replication"].flatMap((group) =>
    Object.entries({ sonnet: "sonnet-high", opus: "opus-medium" }).flatMap(([family, baseline]) =>
      ["xhigh", "max"].flatMap((effort) => {
        const entry = `${family}-${effort}`;
        const within = contrast(group, baseline, entry);
        const haiku = contrast(group, "haiku-max", entry);
        if (!within || !haiku) return [];
        return [[label(entry), group === "benchmark" ? "Original" : "Fresh",
          within.n, estimate(within), estimate(haiku), apiPerQuote(group, entry)]];
      }))));
  forest(node("signal-chart"), Object.entries(data.signal)
    .map(([entry, r]) => point(r.metrics.selectivity, label(entry)))
    .sort((a, b) => b.mean - a.mean), "0");
  table(node("signal-details"), Object.entries(data.signal).map(([entry, r]) => [
    label(entry), ...["card", "client", "ideal_card", "card_trade_gain"]
      .map((key) => estimate(point(r.metrics[key], key))),
  ]));
  forest(node("calculator-chart"), data.paired
    .filter((r) => r.treatment === "calculator")
    .map((r) => point(r, label(r.comparison)))
    .sort((a, b) => b.mean - a.mean), "0");
  const calculatorCosts = Object.entries(data.calculator_costs).filter(([, cost]) =>
    cost.deals >= 48 && cost.calculator_usd < cost.plain_usd * 0.95);
  if (calculatorCosts.length) {
    const entries = new Intl.ListFormat("en", { type: "conjunction" }).format(calculatorCosts.map(([entry, cost]) =>
      `${label(entry)} by ${Math.round(100 * (1 - cost.calculator_usd / cost.plain_usd))}%`));
    node("calculator-cost-note").textContent = `API cost fell on matched quotes for ${entries}. Estimates include retries.`;
  }
  table(node("calculator-details"), Object.entries(data.calculator_costs).map(([entry, cost]) => [
    label(entry), cost.deals, usdPerCall.format(cost.plain_usd), usdPerCall.format(cost.calculator_usd),
    Math.round(cost.output_token_change.mean).toLocaleString("en-US"),
  ]));
  if (Object.keys(data.mixed_signal).length) {
    node("mixed-signal-panel").hidden = false;
    forest(node("mixed-signal-chart"), Object.entries(data.mixed_signal)
      .map(([entry, r]) => point(r.metrics.update_error, label(entry))), "0");
    table(node("mixed-signal-details"), Object.entries(data.mixed_signal).map(([entry, r]) => [
      label(entry), cents(r.metrics.observed_update.mean), cents(r.metrics.ideal_update.mean),
    ]));
  }
  table(node("research-coverage"), Object.entries(data.coverage).map(([stage, r]) => [
    stageNames[stage] || stage, `${r.valid} / ${r.started}`, r.planned, r.attempts,
    r.truncations, usd.format(r.cost_nanos / 1e9),
  ]));
  table(node("usage-details"), Object.entries(data.usage)
    .sort(([a], [b]) => entriesInOrder.indexOf(a) - entriesInOrder.indexOf(b))
    .map(([entry, r]) => [
      label(entry), r.valid.toLocaleString("en-US"), r.input_tokens.toLocaleString("en-US"),
      r.output_tokens.toLocaleString("en-US"), r.truncations, usd.format(r.cost_nanos / 1e9),
    ]));
  node("batch-note").textContent = data.batch_spend_usd
    ? `Batch requests cost ${usd.format(data.batch_spend_usd)}. At standard token rates the same tokens cost ${usd.format(data.batch_spend_usd * 2)}.`
    : "All settled calls used the standard Anthropic Messages rate.";

})();
