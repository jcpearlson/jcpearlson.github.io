/* global passwordWeights, predictPassword */
(() => {
  const lab = document.querySelector("[data-password-lab]");
  const loading = lab.querySelector("[data-lab-loading]");
  const content = lab.querySelector("[data-lab-content]");
  const form = lab.querySelector("form");
  const pairStatus = lab.querySelector("[data-pair-status]");
  const tokens = lab.querySelector("[data-tokens]");
  const attentionCaption = lab.querySelector("[data-attention-caption]");
  const attentionHead = lab.querySelector("[data-attention-head]");
  const bars = lab.querySelectorAll("[data-output]");
  const probabilityTitle = lab.querySelector("[data-probability-title]");
  const completion = lab.querySelector("[data-completion]");
  const status = lab.querySelector("[data-status]");
  const advance = lab.querySelector("[data-advance]");
  const restart = lab.querySelector("[data-restart]");
  let generated = [];
  let nextToken;

  function percent(value) {
    if (value > 0.999 && value < 1) return ">99.9%";
    if (value < 0.001 && value > 0) return "<0.1%";
    return `${(100 * value).toFixed(1)}%`;
  }

  function underlined(text) {
    const word = document.createElement("span");
    word.className = "key-token-highlight";
    word.textContent = text;
    return word;
  }

  function tokenItem({ visitor, description, detail }, weights, current, mostAttended) {
    const item = document.createElement("li");
    const row = document.createElement("div");
    row.classList.toggle("key-input-row", Boolean(weights));
    item.append(row);
    const text = document.createElement("span");
    text.className = "key-token";
    text.classList.toggle("key-token-current", current);
    text.append(
      mostAttended && visitor ? underlined(visitor) : visitor,
      description,
      current || mostAttended ? underlined(detail) : detail
    );
    row.append(text);

    weights?.forEach((weight, index) => {
      const cell = document.createElement("span");
      cell.className = "key-attention-value";
      cell.style.setProperty("--fraction", (weight * 100) + "%");
      const label = document.createElement("span");
      label.className = "visually-hidden";
      label.textContent = "Block " + (index + 1) + " attention ";
      cell.append(label, percent(weight));
      row.append(cell);
    });
    return item;
  }

  function render(announce = false) {
    const { model, fox, raven, knocks } = form.elements;
    const heldOut = passwordWeights.heldOutPairs.some(
      ([foxPassword, ravenPassword]) => foxPassword === fox.value && ravenPassword === raven.value
    );
    pairStatus.textContent = heldOut
      ? "This password pair was held out of training."
      : "This password pair appeared in training.";
    const prompt = [
      { visitor: "Fox", description: " knocks ", detail: "twice" },
      { visitor: "Raven", description: " knocks ", detail: "three times" },
      { visitor: "Fox", description: "’s password is ", detail: fox.value },
      { visitor: "Raven", description: "’s password is ", detail: raven.value },
      { visitor: "", description: "Someone knocks ", detail: knocks.value },
    ];

    const done = generated.at(-1) === "." || generated.length === 2;
    const prefix = done ? generated.slice(0, -1) : generated;
    const lines = [...prompt, ...prefix.map(detail => ({ visitor: "", description: "", detail }))];
    const context = lines.map(({ visitor, description, detail }) => visitor + description + detail);
    const { outputs, probabilities, attention, top } = predictPassword(model.value, context);
    nextToken = top;

    const strongest = attention?.map(row => row.indexOf(Math.max(...row))) ?? [];
    tokens.replaceChildren(...lines.map((line, i) =>
      tokenItem(line, attention?.map(row => row[i]), i === lines.length - 1, strongest.includes(i))
    ));
    attentionCaption.hidden = attention === null;
    attentionHead.hidden = attention === null;

    bars.forEach(row => {
      const index = outputs.indexOf(row.dataset.output);
      const probability = probabilities[index];
      row.classList.toggle("key-output-top", outputs[index] === top);
      row.style.setProperty("--fraction", `${probability * 100}%`);
      row.querySelector("[data-percentage]").textContent = percent(probability);
    });

    probabilityTitle.textContent = done ? "Last-step probabilities" : "Next-token probabilities";
    const text = generated.join(" ").replace(" .", ".");
    completion.textContent = text || "…";
    advance.disabled = done;
    restart.disabled = generated.length === 0;
    if (announce) {
      const tokenName = top === "." ? "period" : top;
      const prediction = `The most likely next token is ${tokenName} at ${percent(probabilities[outputs.indexOf(top)])}.`;
      if (done) {
        status.textContent = `Generation complete. The model produced ${text.endsWith(".") ? text : text + "."}`;
      } else {
        status.textContent = text
          ? `Generated ${text}. ${prediction}`
          : `${pairStatus.textContent} ${prediction}`;
      }
    }
  }

  function reset() {
    generated = [];
    render(true);
  }

  form.addEventListener("change", reset);
  advance.addEventListener("click", () => {
    generated.push(nextToken);
    render(true);
    if (advance.disabled) restart.focus();
  });
  restart.addEventListener("click", () => {
    reset();
    advance.focus();
  });
  document.addEventListener("click", event => {
    const link = event.target.closest?.("[data-key-model]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    form.reset();
    form.elements.fox.value = link.dataset.foxPassword ?? form.elements.fox.value;
    form.elements.raven.value = link.dataset.ravenPassword ?? form.elements.raven.value;
    form.elements.knocks.value = link.dataset.knocks ?? form.elements.knocks.value;
    const radio = form.querySelector('input[name="model"][value="' + link.dataset.keyModel + '"]');
    radio.checked = true;
    reset();
    lab.scrollIntoView();
    radio.focus({ preventScroll: true });
  });

  render();
  content.hidden = false;
  loading.hidden = true;
})();
