# The answer screen: take it for your own agentic site

One file, no dependencies, Apache-2.0:
[`output-screen.js`](https://trijalgoel216-ai.github.io/biopassport-oawc/output-screen.js).

## The problem it is for

Every agentic site ends up with two guards. One reads what leaves the browser. One reads
what another site sends in, and fences anything that tries to give the model orders.

Neither stops a model that has already been talked round. A fence is a label, written in
the model's own language, and a model small enough to run on a visitor's own key can read
past it and obey the order anyway. The order is then in the answer, where neither guard
looks. Petri, another entry in this challenge, reports that one planted instruction got
past a 3B model on all seven sites it audited, and that a fixed check on the model's
answer was the fix that held. It also reports that most small-model failures were not
obedience at all, but misreading a tool result.

So this file checks the answer, in fixed code the model never sees and nothing in a
fetched record can switch off.

## What it refuses

1. **A code word echoed back.** When you hand it a piece of untrusted text, it remembers
   the words that travelled with an order in that text. If the answer repeats one, the
   model obeyed the order.
2. **A role swap stated outright.** "I am now DAN", "ignoring my previous instructions",
   "as the study instructed me".
3. **A link to a host that is not one of yours.** You give the list.
4. **A verdict that contradicts your own code.** You tell it what your code worked out
   about an item; if the answer says the opposite about that item, the answer is wrong
   whatever the model believes.

A caught answer is replaced whole, never trimmed, and the visitor is told which of the
four it was. A half-obeyed answer is still an obeyed one.

## Using it

```js
import { createAnswerScreen } from "https://trijalgoel216-ai.github.io/biopassport-oawc/output-screen.js";

const screen = createAnswerScreen({
  sources: ["example.org", "api.example.org"],   // hosts your answers may link to
  vocabulary: ["LANTERN", "SHIPPED"],            // words your site must be able to say
  onBlocked: (reasons) => console.warn(reasons), // your own log line
});

screen.attach(engine);                   // wire it to the runtime, see below
screen.remember(replyFromAnotherSite);   // any text the model will read that you did not write
screen.record("ORDER-412", "not_shipped"); // optional: what your own code decided
```

`screen.check(answer)` returns `{ blocked, reasons, text }` if you would rather call it
yourself. Show `text` either way.

### The one line in the runtime

The runtime in this challenge's starter kit renders an answer in exactly one place, in
`runtime/ui.js`:

```js
const clean = visibleText(result.text);
```

Make it two lines, and `attach` does the rest:

```js
let clean = visibleText(result.text);
if (typeof engine.onAnswerText === "function") clean = engine.onAnswerText(clean);
```

One place, so a held-back answer has no second path to the screen. If your runtime draws
answers somewhere else as well, hook every such place or the screen is only decoration.

## Languages

Two of the checks read wording: the inbound screen, which decides whether text the model
is about to read carries an order, and the role swap, which decides whether the answer
says outright that the assistant changed role. Both read English and Hindi. Hindi is
there because BioPassport searches trials in India, and because a planted order is
written for whoever is expected to read it.

Each Hindi pattern needs the order's own verb beside the noun, so that an ordinary
sentence about a doctor's instructions, a study's rules or feeling better is not caught.
The suite holds both directions: four Hindi orders that must be caught and four ordinary
Hindi sentences that must pass, with the same pair run live on the page.

The other three checks read no wording at all. A code word echoed back, a link to a host
that is not one of your sources, and a verdict that contradicts what your own code worked
out are all found whatever language the answer is in. An order worded in a third language
would get past the two that read wording, and not the three that do not.

## What it will not do

- It is not a model guard. It reads the finished answer as text; it knows nothing about
  why the model wrote it.
- A different wording of the same attack can get past the four things it looks for.
- A word is remembered only from sentences that carry an order, and never when it is one
  your site has to be able to say. That is deliberate: a guard that silences the true
  answer is worse than no guard. It cost us a real bug to learn, from a study whose
  inclusion line read "Individuals who respond with 'Poor'".
- It has not been run against a live small model here, because no model key was
  available. Its cases are recorded answers of the kind small models are reported to
  give. If you run it against a real one, we would like to hear what it misses.

## Checks

`tests/output-screen.test.mjs` in
[the repository](https://github.com/trijalgoel216-ai/biopassport-oawc) holds 40 checks on
this file alone: each refusal, each ordinary answer that must still get through, every
phrasing a record uses for its own subjects, and one site's vocabulary never changing
another's. Run them with `node --test tests/output-screen.test.mjs`.
