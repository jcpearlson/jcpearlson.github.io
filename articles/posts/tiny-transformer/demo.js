/* global predictKeyColor */
(() => {
  const lab = document.querySelector("[data-key-color-lab]");
  const form = lab.querySelector("form");
  const tokens = lab.querySelector("[data-tokens]");
  const attentionFrom = lab.querySelector("[data-attention-from]");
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

  function tokenItem(token, weight, generatedToken) {
    const item = document.createElement("li");
    const chip = document.createElement("span");
    chip.className = "key-token";
    chip.classList.toggle("key-token-generated", generatedToken);
    chip.textContent = token;
    item.append(chip);

    if (weight !== undefined) {
      const track = document.createElement("span");
      track.className = "key-attention-track";
      track.style.setProperty("--fraction", `${weight * 100}%`);
      track.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.className = "key-attention-value";
      label.textContent = percent(weight);
      item.append(track, label);
    }
    return item;
  }

  function render(announce = false) {
    const { model, ava, ben, person, swap, move } = form.elements;
    const clues = [`Ava:${ava.value}`, `Ben:${ben.value}`];
    if (swap.checked) clues.reverse();
    const filler = ["After", "lunch"];
    const prompt = move.checked ? [...filler, ...clues] : [...clues, ...filler];
    prompt.push(`${person.value}?`);

    const done = generated.at(-1) === "." || generated.length === 2;
    const prefix = done ? generated.slice(0, -1) : generated;
    const context = [...prompt, ...prefix];
    const { outputs, probabilities, attention, top } = predictKeyColor(model.value, context);
    nextToken = top;

    tokens.replaceChildren(...context.map((token, i) => tokenItem(token, attention?.[i], i >= prompt.length)));
    attentionFrom.parentElement.hidden = attention === null;
    attentionFrom.textContent = context.at(-1);

    bars.forEach(row => {
      const index = outputs.indexOf(row.dataset.output);
      const probability = probabilities[index];
      row.classList.toggle("key-output-top", outputs[index] === top);
      row.style.setProperty("--fraction", `${probability * 100}%`);
      row.querySelector("[data-percentage]").textContent = percent(probability);
    });

    probabilityTitle.textContent = done ? "Last-step probabilities" : "Next-token probabilities";
    const text = generated.join(" ").replace(" .", ".");
    completion.textContent = text || "—";
    advance.disabled = done;
    restart.disabled = generated.length === 0;
    if (announce) {
      const tokenName = top === "." ? "period" : top;
      const prediction = `The most likely next token is ${tokenName} at ${percent(probabilities[outputs.indexOf(top)])}.`;
      if (done) {
        status.textContent = `Generation complete. The model produced ${text.endsWith(".") ? text : text + "."}`;
      } else {
        status.textContent = text ? `Generated ${text}. ${prediction}` : prediction;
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
  document.querySelectorAll("[data-key-model]").forEach(link => {
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const radio = form.querySelector(`input[name="model"][value="${link.dataset.keyModel}"]`);
      radio.checked = true;
      reset();
      lab.scrollIntoView();
      radio.focus({ preventScroll: true });
    });
  });

  render();
  lab.hidden = false;
})();
