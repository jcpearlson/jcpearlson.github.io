/* global keyColorWeights */
const predictKeyColor = (() => {
  const { tokens, outputs, contextSize, linear, mlp, transformer } = keyColorWeights;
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

  function decoder(ids) {
    const weights = transformer;
    const embeddings = ids.map(id => weights["embedding.weight"][id]);
    const last = embeddings.at(-1);
    // Only the final row is needed. For this row, every supplied token is in the causal prefix.
    const query = dense(last, weights["query.weight"]);
    const keys = embeddings.map(embedding => dense(embedding, weights["key.weight"]));
    const values = embeddings.map(embedding => dense(embedding, weights["value.weight"]));
    const attention = softmax(keys.map(key => dot(query, key) / Math.sqrt(query.length)));
    const mixed = query.map((_, i) => values.reduce((sum, value, j) => sum + value[i] * attention[j], 0));
    const attended = layerNorm(add(last, mixed), weights["attention_norm.weight"], weights["attention_norm.bias"]);
    const hidden = relu(dense(attended, weights["mlp_in.weight"], weights["mlp_in.bias"]));
    const transformed = dense(hidden, weights["mlp_out.weight"], weights["mlp_out.bias"]);
    const state = layerNorm(add(attended, transformed), weights["mlp_norm.weight"], weights["mlp_norm.bias"]);
    return { scores: dense(state, weights["readout.weight"], weights["readout.bias"]), attention };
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
