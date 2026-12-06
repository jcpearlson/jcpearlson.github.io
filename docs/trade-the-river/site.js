(() => {
  "use strict";

  const { replays: originalReplays, study, forecastHighlights = [] } = window.RIVER_DATA;
  const replays = [...originalReplays, ...(window.TTR_CROSS_MODEL?.replays || [])];
  const byId = (id) => document.getElementById(id);
  const seatName = (seat) => "Seat " + (seat + 1);
  const cents = (value, decimals = 0) =>
    value.toFixed(decimals).replace("-", "−") + "¢";
  const quotePrice = (value) => (value === null ? "—" : cents(value));
  const suits = {
    s: ["♠", "spades"],
    h: ["♥", "hearts"],
    c: ["♣", "clubs"],
    d: ["♦", "diamonds"],
  };
  const rankNames = { A: "ace", K: "king", Q: "queen", J: "jack", T: "10" };

  function card(code, river = false) {
    if (!code) {
      return '<span class="pcard facedown" role="img" aria-label="River face down"><i aria-hidden="true">♠</i></span>';
    }
    const [rank, suit] = code;
    const [pip, name] = suits[suit];
    const classes =
      "pcard" + ("hd".includes(suit) ? " red" : "") + (river ? " river" : "");
    const description = (rankNames[rank] || rank) + " of " + name;
    return (
      '<span class="' +
      classes +
      '" role="img" aria-label="' +
      description +
      '">' +
      (rank === "T" ? "10" : rank) +
      '<i aria-hidden="true">' +
      pip +
      "</i></span>"
    );
  }

  function eventAt(game, index) {
    const last = game.turns.length * 2 + 1;
    if (index === 0) return { kind: "open", lap: 1, done: 0 };
    if (index === last)
      return { kind: "settle", lap: 2, done: game.turns.length };
    const turn = Math.floor((index - 1) / 2);
    return {
      kind: index % 2 ? "quote" : "fill",
      lap: turn < 4 ? 1 : 2,
      number: turn + 1,
      done: Math.floor(index / 2),
      turn: game.turns[turn],
    };
  }

  function quote(turn) {
    return quotePrice(turn.bid) + " / " + quotePrice(turn.ask);
  }

  function fillText(trade) {
    return (
      seatName(trade.buyer) +
      " bought from " +
      seatName(trade.seller) +
      " at " +
      cents(trade.price)
    );
  }

  function publicTable(deal, settled) {
    const board =
      deal.board.map((code) => card(code)).join("") +
      card(settled ? deal.river : null, settled);
    function group(title, cards, boardClass = "") {
      return (
        '<div class="cards-group ' +
        boardClass +
        '"><span>' +
        title +
        '</span><div class="card-row">' +
        cards +
        "</div></div>"
      );
    }
    return (
      group("Community cards", board, "public-board") +
      group("Dollar", deal.A.map((code) => card(code)).join("")) +
      group("Zero", deal.B.map((code) => card(code)).join(""))
    );
  }

  function tape(game, event, view) {
    const visible = event.kind === "quote" ? event.done + 1 : event.done;
    if (visible === 0)
      return "<li>Quotes and fills appear here as the round plays.</li>";
    return game.turns
      .slice(0, visible)
      .map((turn, i) => {
        let fills = "Waiting for responses";
        if (i < event.done) {
          fills = turn.trades.map(fillText).join("<br>") || "No fills";
          const crowded = Object.entries(turn.orderCounts || {}).find(([, count]) => count >= 2);
          if (view === "analyst" && crowded) {
            const [side, count] = crowded;
            fills += `<div class="tape-order-count">${count} ${side} orders · 1 filled</div>`;
          }
        }
        return (
          "<li" +
          (i === visible - 1 ? ' class="active"' : "") +
          '><div class="tape-quote"><span>Turn ' +
          (i + 1) +
          " · " +
          seatName(turn.maker) +
          "</span><span>" +
          quote(turn) +
          '</span></div><div class="tape-fills">' +
          fills +
          "</div></li>"
        );
      })
      .join("");
  }

  const percent = (value) => `${value.toFixed(2)}%`;
  const spread = (values) => Math.max(...values) - Math.min(...values);
  const spreadLabel = (value) => `${Number(value.toFixed(2))} pp`;
  const pointDelta = (value) => {
    const number = value.toFixed(2);
    if (Number(number) === 0) return "0.00 pp";
    return `${value > 0 ? "+" : ""}${number.replace("-", "−")} pp`;
  };
  const seatSymbols = ["S₁", "S₂", "S₃", "S₄"];
  const forecastCheckpoints = [
    { step: "open", done: 0, lap: 1, label: "At the open" },
    { step: "lap-1-end", done: 4, lap: 1, label: "Lap 1 close, before second clue" },
    { step: "lap-2-end", done: 8, lap: 2, label: "Lap 2 close, before the river" },
  ];

  function latestForecast(game, event) {
    for (const checkpoint of forecastCheckpoints.slice().reverse()) {
      if (checkpoint.done > event.done) continue;
      const probe = game.forecasts?.find(({ step }) => step === checkpoint.step);
      if (probe) return { ...checkpoint, values: probe.fair };
    }
    return null;
  }

  function probabilityReference(code, value, description) {
    return `<div class="replay-reference">
      <span class="probability-token">${code}</span>
      <strong>${percent(value)}</strong>
      <small>${description}</small>
    </div>`;
  }

  function seatProbability(game, event, seat, forecast, pooled) {
    const cardsOnly = game.seatValues[event.lap - 1][seat];
    const client = game.deal.clients[seat];
    const cards = game.deal.dead[seat].slice(0, event.lap).map((code) => card(code)).join("");
    const modelValue = forecast?.values[seat];
    const hasForecast = Number.isFinite(modelValue);
    const markersAlign = hasForecast && forecast.lap === event.lap;
    const forecastLine = hasForecast ? `
      <div class="replay-model-forecast">
        <span>Model forecast</span><strong>${percent(modelValue)}</strong>
        <small>${pointDelta(modelValue - game.seatValues[forecast.lap - 1][seat])} vs cards then</small>
      </div>` : "";
    const clientLabel = { none: "No client", long: "Long client", short: "Short client" }[client];
    const effort = game.seatEfforts?.[seat];
    const role = effort ? `${effort[0].toUpperCase() + effort.slice(1)} · ${clientLabel}` : clientLabel;
    return `<article class="replay-seat-probability" aria-label="${seatName(seat)} probabilities">
      <h4>${seatName(seat)}</h4>
      <p class="replay-seat-role">${role}</p>
      <div class="dead-cards">${cards}</div>
      <div class="replay-seat-value">
        <span class="probability-token">P(D | C + ${seatSymbols[seat]})</span>
        <strong>${percent(cardsOnly)}</strong>
      </div>
      <div class="replay-value-rail" aria-hidden="true">
        <span style="width:${cardsOnly}%"></span>
        ${markersAlign ? `<i style="left:${modelValue}%"></i>` : ""}
      </div>
      <small>${pointDelta(cardsOnly - game.publicValue)} vs public${Number.isFinite(pooled)
        ? ` · ${pointDelta(cardsOnly - pooled)} vs pooled` : ""}</small>
      ${forecastLine}
    </article>`;
  }

  function privateView(game, event, view, highlight) {
    const analyst = view === "analyst";
    const pooled = analyst ? game.pooledValues?.[event.lap - 1] : undefined;
    const references = probabilityReference("P(D | C)", game.publicValue, "Public cards · 44 candidate rivers") +
      (Number.isFinite(pooled) ? probabilityReference(
        "P(D | C + S₁ + … + S₄)", pooled,
        `Revealed clues pooled · ${44 - event.lap * 4} candidate rivers`,
      ) : "");
    const referenceRow = `<div class="replay-references">${references}</div>`;
    if (view === "public") return referenceRow;
    const forecast = latestForecast(game, event);
    const seats = analyst ? [0, 1, 2, 3] : [Number(view)];
    const heading = analyst ? "Compare all four seats" : "Cards and forecasts from this seat";
    const forecastTime = forecast ? `<p class="replay-forecast-checkpoint">Last recorded forecast · ${forecast.label}</p>` : "";
    const forecastSpread = analyst && forecast && forecast.values.every(Number.isFinite) ? `
      <dl class="replay-forecast-spread">
        <div><dt>Forecast spread</dt><dd>${spreadLabel(spread(forecast.values))}</dd></div>
        <div><dt>Cards-only spread at the same checkpoint</dt>
          <dd>${spreadLabel(spread(game.seatValues[forecast.lap - 1]))}</dd></div>
        ${highlight?.kind === "split" ? `<div><dt>Gap between the middle forecasts</dt>
          <dd>${spreadLabel(highlight.middleGap)}</dd></div>` : ""}
      </dl>` : "";
    return `${referenceRow}
      <h3 class="replay-information-title">${heading}</h3>
      <p class="replay-information-note">Each seat’s card value averages ${44 - event.lap} candidate rivers.</p>
      ${forecastTime}
      ${forecastSpread}
      <div class="replay-seat-probabilities${analyst ? " all-seats" : ""}">
        ${seats.map((seat) => seatProbability(game, event, seat, forecast, pooled)).join("")}
      </div>
      <p class="replay-information-note">${forecast
        ? "An outlined marker shows a forecast made with the current set of clues. A forecast can also use the tape."
        : "This branch records quotes and orders. Model forecasts are available in the full-game pilot."}</p>`;
  }

  function ledger(game, event) {
    const settled = event.kind === "settle";
    const state = game.deal.clients.map(() => ({ cash: 0, net: 0 }));
    for (const turn of game.turns.slice(0, event.done)) {
      for (const { buyer, seller, price } of turn.trades) {
        state[buyer].cash -= price;
        state[buyer].net++;
        state[seller].cash += price;
        state[seller].net--;
      }
    }
    const headings = settled
      ? ["Seat", "Net", "Bonus", "Expected", "Realized"]
      : ["Seat", "Net", "Cash"];
    const rows = state.map(({ cash, net }, seat) => {
      const score = game.scores[seat];
      const name = seatName(seat);
      if (settled)
        return [
          name,
          net,
          cents(score.bonus),
          cents(score.expected36 / 36, 2),
          cents(score.realized),
        ];
      return [name, net, cents(cash)];
    });
    return (
      '<table class="ledger-table" aria-label="' +
      (settled ? "Settlement" : "Seat balances") +
      '"><thead><tr>' +
      headings
        .map((heading) => '<th scope="col">' + heading + "</th>")
        .join("") +
      "</tr></thead><tbody>" +
      rows
        .map(
          ([name, ...values]) =>
            '<tr><th scope="row">' +
            name +
            "</th>" +
            values.map((value) => "<td>" + value + "</td>").join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table>"
    );
  }

  const matches = byId("game-select");
  const perspective = byId("view-select");
  const slider = byId("replay-slider");
  const previous = byId("prev-step");
  const play = byId("play-steps");
  const next = byId("next-step");
  const marketTape = byId("market-tape");
  let step = 2;
  let timer = null;

  const highlightLabels = {
    open: "Biggest gap at the open",
    "lap-1-end": "Biggest gap after lap 1",
    "lap-2-end": "Biggest gap after lap 2",
    split: "Biggest split between two pairs",
  };
  const highlights = forecastHighlights.map((clip) => ({
    ...clip,
    eventIndex: forecastCheckpoints.find(({ step }) => step === clip.checkpoint).done * 2,
  }));
  const highlightButtons = highlights.map((clip) => {
    const button = document.createElement("button");
    button.type = "button";
    const name = document.createElement("span");
    name.textContent = highlightLabels[clip.kind];
    const value = document.createElement("strong");
    value.textContent = spreadLabel(clip.kind === "split" ? clip.middleGap : clip.range);
    const deal = document.createElement("small");
    deal.textContent = replays[clip.game].name;
    button.append(name, value, deal);
    button.addEventListener("click", () => {
      pause();
      matches.value = String(clip.game);
      perspective.value = "analyst";
      matches.focus();
      move(clip.eventIndex);
    });
    return button;
  });
  byId("forecast-highlights").replaceChildren(...highlightButtons);

  replays.forEach((game, i) => matches.add(new Option(game.name, String(i))));
  const params = new URLSearchParams(window.location.search);
  const pricingExample = originalReplays.findIndex(({ seed }) => seed === 12102);
  if (replays.length > originalReplays.length &&
      params.get("study") === "cross-model") {
    matches.value = String(originalReplays.length);
  } else if (params.get("replay") === "17101") {
    step = 1;
  } else if (params.get("replay") === "12102" && pricingExample >= 0) {
    matches.value = String(pricingExample);
    step = 9;
  } else if (highlights.length) {
    matches.value = String(highlights[0].game);
    step = highlights[0].eventIndex;
  }

  function repaint() {
    const gameIndex = Number(matches.value);
    const game = replays[gameIndex];
    const view = perspective.value;
    const event = eventAt(game, step);
    const activeHighlight = highlights.find((clip) => clip.game === gameIndex && clip.eventIndex === step);
    const last = game.turns.length * 2 + 1;
    const stage = byId("replay-stage");
    const headline = byId("replay-headline");
    if (event.kind === "open") {
      stage.textContent = "At the open";
      headline.textContent = "The first clues are dealt";
    } else if (event.kind === "settle") {
      stage.textContent = "Settlement";
      const result =
        game.payout === 100
          ? "Dollar wins"
          : game.payout === 50
            ? "The hands tie"
            : "Zero wins";
      headline.textContent = result + " · " + cents(game.payout) + " per share";
    } else {
      stage.textContent = "Lap " + event.lap + " · Turn " + event.number;
      if (event.kind === "quote") {
        headline.textContent =
          seatName(event.turn.maker) + " quotes " + quote(event.turn);
      } else {
        const fills = event.turn.trades.length;
        headline.textContent =
          fills === 2
            ? "Both sides fill"
            : fills === 1
              ? fillText(event.turn.trades[0])
              : "The quote expires without a fill";
      }
    }
    byId("replay-felt").innerHTML = publicTable(
      game.deal,
      event.kind === "settle",
    );
    byId("private-view").innerHTML = privateView(game, event, view, activeHighlight);
    byId("seat-ledger").innerHTML = ledger(game, event);
    byId("replay-source").textContent = game.source;
    highlights.forEach((clip, i) => {
      highlightButtons[i].setAttribute("aria-pressed",
        String(clip === activeHighlight && view === "analyst"));
    });
    marketTape.innerHTML = tape(game, event, view);
    marketTape.scrollTop = marketTape.scrollHeight;
    slider.max = String(last);
    slider.value = String(step);
    slider.setAttribute(
      "aria-valuetext",
      stage.textContent + " · " + headline.textContent,
    );
    byId("replay-progress").textContent = step + 1 + " / " + (last + 1);
    previous.disabled = step === 0;
    next.disabled = step === last;
    play.textContent =
      timer !== null ? "Pause" : step === last ? "Restart" : "Play";
  }

  function pause() {
    if (timer === null) return;
    window.clearInterval(timer);
    timer = null;
  }

  function move(position) {
    step = Math.max(0, Math.min(Number(slider.max), position));
    repaint();
  }

  play.addEventListener("click", () => {
    if (timer !== null) {
      pause();
      repaint();
      return;
    }
    if (step === Number(slider.max)) step = 0;
    timer = window.setInterval(() => {
      if (step + 1 >= Number(slider.max)) pause();
      move(step + 1);
    }, 1450);
    repaint();
  });
  for (const [button, delta] of [
    [previous, -1],
    [next, 1],
  ]) {
    button.addEventListener("click", () => {
      pause();
      move(step + delta);
    });
  }
  slider.addEventListener("input", () => {
    pause();
    move(Number(slider.value));
  });
  perspective.addEventListener("change", repaint);
  matches.addEventListener("change", () => {
    pause();
    move(0);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && timer !== null) {
      pause();
      repaint();
    }
  });
  repaint();

  const chartButtons = [...document.querySelectorAll("[data-chart]")];
  const chart = byId("effort-chart");
  const chartLabels = {
    make: "Making a quote",
    take: "Taking a quote",
    tape: "Earlier tape shown",
    withheld: "Earlier tape withheld",
  };
  const domain =
    Math.ceil(
      Math.max(
        ...Object.values(study.scores)
          .flat()
          .map((row) => row.interval95[1]),
      ) / 4,
    ) * 4;
  const scale = (value) => ((100 * value) / domain).toFixed(2) + "%";
  const ticks = Array.from(
    { length: domain / 4 + 1 },
    (_, i) => "<span>" + i * 4 + "¢</span>",
  ).join("");

  function renderChart(group) {
    chart.setAttribute(
      "aria-label",
      chartLabels[group] + " · expected profit in cents",
    );
    chart.innerHTML =
      study.scores[group]
        .map(({ effort, mean, interval95 }) => {
          const [low, high] = interval95;
          const range =
            "95% interval " + cents(low, 2) + " to " + cents(high, 2);
          return (
            '<div class="chart-row' +
            (effort === "Max" ? " max" : "") +
            '" title="' +
            range +
            '">' +
            "<span>" +
            effort +
            '</span><div class="chart-track" aria-hidden="true">' +
            '<div class="chart-fill" style="width:' +
            scale(mean) +
            '"></div>' +
            '<div class="chart-whisker" style="left:' +
            scale(low) +
            ";width:" +
            scale(high - low) +
            '"></div></div><span class="chart-value" aria-label="' +
            cents(mean, 2) +
            ", " +
            range +
            '">' +
            cents(mean, 2) +
            "</span></div>"
          );
        })
        .join("") +
      '<div class="chart-axis" aria-hidden="true">' +
      ticks +
      "</div>";
    chartButtons.forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.chart === group),
      ),
    );
  }

  chartButtons.forEach((button) =>
    button.addEventListener("click", () => renderChart(button.dataset.chart)),
  );
  renderChart("make");

  const scene = document.querySelector(".hero-scene");
  if (
    window.matchMedia(
      "(hover: hover) and (prefers-reduced-motion: no-preference)",
    ).matches
  ) {
    scene.addEventListener("pointermove", (event) => {
      const rect = scene.getBoundingClientRect();
      const horizontal = (event.clientX - rect.left) / rect.width - 0.5;
      const vertical = (event.clientY - rect.top) / rect.height - 0.5;
      scene.style.setProperty("--table-tilt", -13 + 6 * horizontal + "deg");
      scene.style.setProperty("--table-pitch", 26 - 10 * vertical + "deg");
    });
    scene.addEventListener("pointerleave", () => {
      scene.style.removeProperty("--table-tilt");
      scene.style.removeProperty("--table-pitch");
    });
  }
})();
