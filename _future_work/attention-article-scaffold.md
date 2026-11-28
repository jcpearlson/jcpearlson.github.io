# How a Tiny Transformer Finds the Right Word

Follow one next-token prediction from a single linear layer to a small decoder-only transformer. The reader should be able to explain what a hidden layer adds, what attention adds, and how a prediction becomes part of the next input.

## Scaffold

1. **Open with a prediction.** Ava has a red key and Ben has a blue one. Ask for Ava’s color, then change the question to Ben’s. Keep the input and output visible in a single interactive panel.
2. **Add scores with a single layer.** Each token contributes to each output score according to its slot. Switch who’s being asked about and explore a case where adding the same cue-dependent adjustment cannot select the right color across both clue arrangements.
3. **Combine clues with an MLP.** Add a hidden layer with a nonlinear activation. Show how a hidden feature can respond to a combination such as “asked for Ava” and “Ava has red.” Then move the clues into positions withheld during training.
4. **Look up clues with attention.** Use the question token as the query. Print the model’s actual attention weights below the input tokens. Switch the question or move the clues and watch the weights alongside the prediction. Draw the path from attention through the per-token MLP to the output probabilities.
5. **Generate a sequence.** Append the model’s predicted color to its context, run another step, and stop when it emits a period. Put the training setup and code in a short expandable note.

## Critique and revisions

- **The units have to make the one-block example work.** A single attention head sees each earlier input token on its own at this layer. Tokenize `Ava:red` as one unit and `Ava?` as another so a clue carries both the owner and color and the query carries the name. Show those units directly in the panel.
- **The two failures teach different things.** A single additive layer cannot implement every conditional lookup in this puzzle. The MLP can represent the lookup at fixed positions. Its behavior on shifted clues is a measured result from these training examples and these input choices. Evaluate both layouts exhaustively and use the measured behavior in the copy.
- **The attention bars need a precise label.** Label them as weights in the current prediction’s attention calculation and keep the output probabilities visually distinct. Use edits to show how outputs actually respond.
- **A vocabulary of four outputs keeps generation small.** Predict a color, append it, and predict the period. Show the changed input on the second step so generation amounts to a visible loop. Acknowledge the constrained toy corpus and include the real training and inference code.
- **The explanation needs one shared visual.** Keep the controls and probability bars in the same place across models. Pair each section with one experiment readers can run. Leave backpropagation, multiple heads, and tokenizer design outside the main path.
