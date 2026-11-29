/* global passwordWeights */
const predictPassword = (() => {
  const { tokens, outputs, contextSize, linear, mlp, transformer } = passwordWeights;
  const tokenIds = new Map(tokens.map((token, index) => [token, index]));
  const dot = (left, right) => left.reduce((sum, value, i) => sum + value * right[i], 0);
  const add = (left, right) => left.map((value, i) => value + right[i]);
  const dense = (input, weights, bias) =>
    weights.map((row, i) => dot(input, row) + (bias ? bias[i] : 0));
  const relu = values => values.map(value => Math.max(0, value));

  function softmax(scores) {
    const max = Math.max(...scores);
    const weights = scores.map(score => Math.exp(score - max));
    const sum = weights.reduce((a, b) => a + b, 0);
    return weights.map(weight => weight / sum);
  }

  function layerNorm(values, scale, bias) {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
    return values.map((value, i) => (value - mean) / Math.sqrt(variance + 1e-5) * scale[i] + bias[i]);
  }

  function fixedSlots(ids) {
    const slotWidth = tokens.length - 1;
    const features = Array(contextSize * slotWidth).fill(0);
    ids.forEach((id, position) => {
      features[position * slotWidth + id - 1] = 1;
    });
    return features;
  }

  function decoderBlock(states, weight) {
    const keys = states.map(state => dense(state, weight("key.weight")));
    const values = states.map(state => dense(state, weight("value.weight")));
    const attention = [];
    const nextStates = states.map((state, position) => {
      const query = dense(state, weight("query.weight"));
      const prefix = keys.slice(0, position + 1);
      const weights = softmax(prefix.map(key => dot(query, key) / Math.sqrt(query.length)));
      attention.push(weights);
      const mixed = state.map((_, i) => weights.reduce((sum, score, j) => sum + score * values[j][i], 0));
      const attended = layerNorm(add(state, mixed), weight("attention_norm.weight"), weight("attention_norm.bias"));
      const hidden = relu(dense(attended, weight("mlp_in.weight"), weight("mlp_in.bias")));
      const transformed = dense(hidden, weight("mlp_out.weight"), weight("mlp_out.bias"));
      return layerNorm(add(attended, transformed), weight("mlp_norm.weight"), weight("mlp_norm.bias"));
    });
    return { states: nextStates, finalAttention: attention.at(-1) };
  }

  function decoder(ids) {
    const embeddings = ids.map(id => transformer["embedding.weight"][id]);
    const first = decoderBlock(embeddings, name => transformer["blocks.0." + name]);
    const second = decoderBlock(first.states, name => transformer["blocks.1." + name]);
    const scores = dense(second.states.at(-1), transformer["readout.weight"], transformer["readout.bias"]);
    return { scores, attention: [first.finalAttention, second.finalAttention] };
  }

  return (model, prompt) => {
    const ids = prompt.map(token => tokenIds.get(token));
    let scores;
    let attention = null;
    if (model === "transformer") {
      ({ scores, attention } = decoder(ids));
    } else if (model === "mlp") {
      const hidden = relu(dense(fixedSlots(ids), mlp["0.weight"], mlp["0.bias"]));
      scores = dense(hidden, mlp["2.weight"], mlp["2.bias"]);
    } else {
      scores = dense(fixedSlots(ids), linear["0.weight"], linear["0.bias"]);
    }
    const probabilities = softmax(scores);
    const top = outputs[scores.indexOf(Math.max(...scores))];
    return { outputs, probabilities, attention, top };
  };
})();
