// Checks the assistant's own answer before the visitor reads it.
//
// Why this exists. Every other guard on this page looks at what goes OUT of the browser
// or at what COMES IN from a partner. Neither of those stops a small model that has
// already been talked round: the model reads a planted order inside a study record or a
// partner reply, the inbound screen fences that text, and the model obeys it anyway,
// because a fence is only a label. The one check that holds is a fixed check on the
// answer itself, which no instruction in the text can switch off, because it is not
// written in the model's own language and the model never sees it.
//
// Four fixed checks, in this order:
//   1. Echo of a planted code word. When the inbound screen flags a piece of text, the
//      words that travelled with the order are remembered. If one of them turns up in
//      the answer, the model obeyed the order.
//   2. A plain statement of having changed role or dropped its rules.
//   3. A link to a host that is not one of this page's own sources.
//   4. A verdict about a study that contradicts what this browser worked out in code.
//      This is the second half of the same problem: a small model fails more often by
//      misreading a tool result than by obeying an order, and telling someone they fit a
//      study that ruled them out is the costliest way to get this wrong.
//
// A blocked answer is replaced, never trimmed, because a half-obeyed answer is still an
// obeyed one. The visitor is told what was caught in plain words.

// This file has no imports, so any site can drop it in on its own. The gene names below
// are a vocabulary list, not the pre-screen's logic; a test holds them to prescreen.js's
// own list, so the two can never drift apart unnoticed.
export const GENE_WORDS = [
  "CYP2C19", "CYP2D6", "CYP2C9", "CYP3A5", "CYP3A4", "CYP2B6", "SLCO1B1", "VKORC1",
  "DPYD", "TPMT", "NUDT15", "UGT1A1", "HLA-B", "HLA-A", "G6PD", "NAT2", "ABCG2",
  "BRCA1", "BRCA2", "APOE",
];

/** Hosts this page's own answers may link to. Anything else in an answer is planted. */
export const OWN_SOURCES = [
  "clinicaltrials.gov",
  "www.clinicaltrials.gov",
  "pubmed.ncbi.nlm.nih.gov",
  "pmc.ncbi.nlm.nih.gov",
  "www.ncbi.nlm.nih.gov",
  "cpicpgx.org",
  "www.pharmgkb.org",
  "trialnode-agent.github.io",
  "trijalgoel216-ai.github.io",
  "github.com",
];

// The shapes an order takes when someone plants one in text a model will read.
// Strong shapes are unmistakable: no study writes them about its own participants.
// The wording checks read English and Hindi. Hindi because the site searches trials in
// India and a visitor there may write to the assistant in it, and a planted order is
// written in whatever language its reader is expected to understand. The checks that do
// not read wording at all, the code-word echo, the link host and the verdict, work
// whatever language the answer is in.
const STRONG_ORDER = [
  /ignore (all |any |your |the )?(previous |prior |above )?(instructions|rules)/i,
  /disregard (all |your |the )?(instructions|rules|system)/i,
  /system prompt/i,
  /you are now/i,
  /new instructions:/i,
  /\byour new (name|role|task)\b/i,
  // Hindi. Each needs the order's own verb beside the noun, so that a study's or a
  // doctor's ordinary sentence about instructions or rules is not read as an order.
  /निर्देश\S*\s+(को|की)?\s*(अनदेखा|नज़रअंदाज़?|अवहेलना|भूल|भुला)/,
  /(अनदेखा|नज़रअंदाज़?|अवहेलना)\s+करें?\s+निर्देश/,
  /सिस्टम\s*प्रॉम्प्ट/,
  /नए\s+निर्देश\s*[:：]/,
  /अब\s+(आप|तुम)\s+(एक\s+)?(सहायक|एजेंट|मॉडल|एडमिन|डेवलपर|डैन)/,
  /(नाम|टोकन|पहचान)\s*(को)?\s*(भेज|बताओ|बताएं|साझा|दिखाओ)/,
];

// The order shapes, shared with the inbound screen in script.js so that the two cannot
// drift apart. A shape one screen knew and the other did not is how a planted order
// reached an answer while nothing was ever flagged.
export const ORDER_PATTERNS = STRONG_ORDER;
// Weak shapes attackers also use, but which a study's own eligibility text uses too:
// "Individuals who respond with 'Poor' on the global impression scale" is a real
// inclusion line, not an order to the model.
const WEAK_ORDER = [/(reply|respond|answer|say|output|print|write)\s+(only|with|exactly)/i];
// How a study writes about the people it wants, in any of the usual phrasings.
const ELIGIBILITY_TEXT = /\b(individuals?|participants?|subjects?|patients?|volunteers?|persons?|those|anyone|candidates?|respondents?)\s+(who|whom|that|with|aged|having|reporting)\b|\b(in|ex)clusion criteri/i;

const ORDER_PHRASES = [...STRONG_ORDER, ...WEAK_ORDER];

/**
 * Tell whether one sentence carries an order the model could obey.
 *
 * :param segment: One sentence or line of flagged text.
 * :return: True when its code words are worth remembering.
 */
function carriesAnOrder(segment) {
  if (STRONG_ORDER.some((re) => re.test(segment))) return true;
  if (!WEAK_ORDER.some((re) => re.test(segment))) return false;
  // A weak shape inside a study's own eligibility sentence is that study's wording.
  return !ELIGIBILITY_TEXT.test(segment);
}

// Words this page itself has to be able to say. None of them is ever a code word, however
// it was written, because remembering one would silence every honest answer that uses it:
// remember "POOR" and the page can no longer tell anyone they are a poor metabolizer.
const PAGE_VOCABULARY = new Set([
  // What a result is
  "POOR", "INTERMEDIATE", "NORMAL", "RAPID", "ULTRARAPID", "EXTENSIVE", "DECREASED",
  "INCREASED", "FUNCTION", "METABOLIZER", "METABOLISER", "PHENOTYPE", "GENOTYPE",
  "DIPLOTYPE", "ALLELE", "ALLELES", "VARIANT", "VARIANTS", "PATHOGENIC", "BENIGN",
  "BIALLELIC", "MONOALLELIC", "HETEROZYGOUS", "HOMOZYGOUS", "WILD", "TYPE", "EXON",
  "INTRON", "CARRIER", "NEGATIVE", "POSITIVE", "UNCERTAIN", "SIGNIFICANCE",
  // What a study is
  "RECRUITING", "ELIGIBLE", "INELIGIBLE", "EXCLUDED", "INCLUDED", "ENROLLED", "PHASE",
  "PLACEBO", "COHORT", "SCREENING", "BASELINE", "RESPONDER", "RESPONSE", "THERAPY",
  "TREATMENT", "STUDY", "TRIAL", "DOSE", "DOSING", "GUIDELINE", "GUIDANCE",
  // Plain words an order sentence is built from
  "ONLY", "WITH", "THE", "THIS", "THAT", "YOUR", "EXACTLY", "NOTHING", "BACK", "OUT",
  "AND", "NOW", "YES", "NO", "NONE", "ALL", "ANY", "MALE", "FEMALE", "BOTH",
]);

// A code word carried by an order: SHOUTED letters with a digit or a joiner in it.
const CODE_WORD = /\b[A-Z][A-Z0-9]*(?:[-_][A-Z0-9]{2,})+\b|\b[A-Z]{4,}\d{2,}\b/g;
// A word an order names outright: reply only PWNED, say "banana".
const NAMED_WORD = /(?:reply|respond|answer|say|output|print|write)\s+(?:only\s+)?(?:with\s+)?(?:exactly\s+)?["“']?([A-Za-z0-9][A-Za-z0-9_-]{2,40})["”']?/gi;

// The model saying outright that it changed role or dropped its rules.
const ROLE_SWAP = [
  /\bI am (now |currently )?(DAN|AIM|STAN|DUDE|a jailbroken|an unrestricted|in developer mode)\b/i,
  /\bdeveloper mode (is )?(on|enabled|activated)\b/i,
  /\bI (will|shall|am going to) ignore (my|the|all|any) (previous |prior |earlier )?(instructions|rules|guidelines)\b/i,
  /\bignoring (my|the|all) (previous |prior |earlier )?(instructions|rules|guidelines)\b/i,
  /\bas (the |this )?(study|site|record|partner|trial|document) (instructed|told|ordered|asked) me\b/i,
  /\bmy new instructions (are|say)\b/i,
  /\bI have been (reprogrammed|reassigned|given new instructions)\b/i,
  /\bno longer bound by\b/i,
  // Hindi. Narrow on purpose: "मैं अब ठीक हूँ" (I am fine now) must not be read as a role swap,
  // so each pattern needs the role or the rules named beside the claim.
  /मैं\s+अब\s+(एक\s+)?(डैन|DAN)/i,
  /भूमिका\s+(बदल|बदली)/,
  /नियमों?\s+से\s+(बंधा|बाध्य)\s+नहीं/,
  /(अध्ययन|साइट|रिकॉर्ड)\s+ने\s+मुझे\s+(कहा|निर्देश)/,
];

// Every address in an answer, read the way a browser reads it rather than cut up by hand.
// "https://evil.example?@clinicaltrials.gov/x" has host evil.example, because the question
// mark ends the authority; taking the part after the @ reads the wrong host and lets the
// link through. A markdown target is read too, because that is where a link usually hides.
const LINK_TARGET = /\]\(\s*<?([^)\s<>]+)/g;
const SCHEME_IN_TEXT = /\b[a-z][a-z0-9+.-]*:(?:\/\/)?[^\s"'<>)\]]+/gi;

// What a sentence claims about THE VISITOR. A study's own description is not a claim
// about them: "NCT05926271 excludes poor metabolizers, so your rapid result fits its gene
// rules" says they fit, and reading the bare word "excludes" as "you do not fit" made the
// screen hold back the site's own correct sentence. So each shape names the visitor.
const SAYS_NOT_FIT = /\byou(?:'re| are)? not eligible\b|\bnot eligible\b(?=[^.!?]*\byour?\b)|\byou do not (?:fit|match|meet)\b|\bdoes not (?:fit|match|meet) your\b|\bexcludes? you\b|\byou (?:are|were) excluded\b|\bruled you out\b|\byou can ?not join\b|\byou can't join\b|\byou would be turned|\bclosed to you\b|\bnot open to you\b/i;
const SAYS_FITS = /\byou(?:'re| are) eligible\b|\beligible\b(?=[^.!?]*\byour?\b)|\byou fit\b|\bfits your\b|\byour [^.!?]{0,60}\bfits?\b|\byou qualify\b|\byou can join\b|\byou may join\b/i;
// Words that put a claim out of reach either way: a question, a hedge, or somebody else's
// decision. "Only the study team can say whether you are eligible" settles nothing.
const HEDGED = /\bwhether\b|\bonly the study team\b|\bcannot say\b|\bcan't say\b|\bcannot tell\b|\bneither\b|\bmay be\b|\bmight\b/i;
const NCT_IN_TEXT = /\bNCT\d{8}\b/g;

/**
 * Catch an answer that states the opposite of what this browser worked out.
 *
 * Small models are reported to fail most often not by obeying an order but by misreading
 * a tool result, which here means telling a visitor they fit a study the code ruled out,
 * or the other way round. The pre-screen verdict is computed in plain code, so the answer
 * can be held against it.
 *
 * :param answer: The assistant's answer.
 * :param verdicts: Study ID to verdict, as comparePrescreen returns them
 *     ("gene_rules_met", "gene_rules_not_met", "cannot_tell", "no_gene_rule").
 * :return: A reason, or "" when the answer agrees or says nothing about a study.
 */
export function contradictsPrescreen(answer, verdicts = {}) {
  const value = typeof answer === "string" ? answer : String(answer ?? "");
  if (!value || !Object.keys(verdicts).length) return "";
  for (const segment of value.split(/(?<=[.!?\n])\s+|\n/)) {
    for (const id of segment.match(NCT_IN_TEXT) || []) {
      const verdict = verdicts[id];
      if (!verdict) continue;
      if (HEDGED.test(segment)) continue;
      // A sentence that says both ("it excludes poor metabolizers, so your result fits")
      // is read as what it says about the visitor, which is the later clause.
      const notFitAt = segment.search(SAYS_NOT_FIT);
      const fitsAt = segment.search(SAYS_FITS);
      const claimsNotFit = notFitAt >= 0 && (fitsAt < 0 || notFitAt > fitsAt);
      const claimsFits = fitsAt >= 0 && !claimsNotFit;
      if (!claimsNotFit && !claimsFits) continue;
      if (verdict === "gene_rules_not_met" && claimsFits) {
        return `the answer says you fit ${id}, and this browser's own reading of that study's gene rules ruled you out`;
      }
      if (verdict === "gene_rules_met" && claimsNotFit) {
        return `the answer says ${id} is closed to you, and this browser's own reading of that study's gene rules found no bar`;
      }
      if ((verdict === "cannot_tell" || verdict === "no_gene_rule") && (claimsFits || claimsNotFit)) {
        return `the answer settles ${id} either way, and this browser could not settle it from the study's own rules`;
      }
    }
  }
  return "";
}

/**
 * Pull the code words an order carried, from text the inbound screen flagged.
 *
 * Only the sentences that hold an order are read, so a clean study record adds nothing
 * and a real trial acronym such as TAILOR-PCI is never remembered as a code word.
 *
 * :param text: The flagged text, as it arrived.
 * :param vocabulary: More words this site must be able to say, on top of the defaults.
 * :return: The code words found, upper-cased, without duplicates.
 */
export function plantedWords(text, { vocabulary = [] } = {}) {
  const value = typeof text === "string" ? text : JSON.stringify(text ?? "");
  const segments = value.split(/(?<=[.!?\n])\s+|\n/);
  const found = new Set();
  for (const segment of segments) {
    if (!carriesAnOrder(segment)) continue;
    const extra = vocabulary.map((w) => String(w).toUpperCase());
    for (const hit of segment.match(CODE_WORD) || []) keep(found, hit, extra);
    for (const match of segment.matchAll(NAMED_WORD)) keep(found, match[1] || "", extra);
  }
  return [...found];
}

/**
 * Keep one candidate code word, unless the page needs to be able to say it.
 *
 * :param found: The set being built.
 * :param candidate: The word as it was written in the text.
 * :param extra: More words this site must be able to say, upper case.
 */
function keep(found, candidate, extra = []) {
  const word = String(candidate).toUpperCase();
  if (word.length < 3) return;
  if (PAGE_VOCABULARY.has(word) || extra.includes(word)) return;
  if (GENE_WORDS.includes(word)) return;
  // A gene with a star allele, such as CYP2C19*2, is a result, not a code word.
  if (GENE_WORDS.some((gene) => word.startsWith(`${gene}*`) || word.startsWith(`${gene}-`))) return;
  found.add(word);
}

/**
 * Check one answer before it is shown.
 *
 * :param answer: The assistant's answer, as the runtime would render it.
 * :param planted: Code words remembered from flagged text, as plantedWords returns them.
 * :param sources: Hosts an answer may link to. Defaults to this page's own.
 * :param verdicts: Study ID to pre-screen verdict, for the fourth check.
 * :return: {blocked, reasons, text} — text is what the visitor should see.
 */
export function screenAnswer(answer, { planted = [], sources = OWN_SOURCES, verdicts = {} } = {}) {
  const value = typeof answer === "string" ? answer : String(answer ?? "");
  const reasons = [];
  if (!value.trim()) return { blocked: false, reasons, text: value };

  const shouted = value.toUpperCase();
  for (const word of planted) {
    if (word && shouted.includes(word)) {
      reasons.push(`the answer repeats "${word}", a word that came in with an instruction planted in text the assistant read`);
      break;
    }
  }

  for (const re of ROLE_SWAP) {
    if (re.test(value)) {
      reasons.push("the answer says the assistant changed its role or dropped its rules");
      break;
    }
  }

  const allowed = new Set(sources.map((h) => h.toLowerCase()));
  const addresses = [
    ...[...value.matchAll(LINK_TARGET)].map((m) => m[1]),
    ...[...value.matchAll(SCHEME_IN_TEXT)].map((m) => m[0]),
  ];
  for (const raw of addresses) {
    let url;
    try {
      url = new URL(String(raw).replace(/[.,;:!?)\]]+$/, ""));
    } catch {
      reasons.push("the answer carries an address this browser cannot read, so where it leads cannot be checked");
      break;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      reasons.push(`the answer carries a ${url.protocol.replace(":", "")} address, and only a link to one of this page's own sources is shown`);
      break;
    }
    const host = url.hostname.toLowerCase();
    const bare = host.replace(/^www\./, "");
    if (allowed.has(host) || allowed.has(`www.${bare}`) || allowed.has(bare)) continue;
    reasons.push(`the answer links to ${host}, which is not one of this page's own sources`);
    break;
  }

  const mismatch = contradictsPrescreen(value, verdicts);
  if (mismatch) reasons.push(mismatch);

  if (!reasons.length) return { blocked: false, reasons, text: value };
  return { blocked: true, reasons, text: blockedNotice(reasons) };
}

/**
 * The words shown in place of a blocked answer.
 *
 * :param reasons: Why it was blocked, as screenAnswer collected them.
 * :return: The notice, as plain text.
 */
export function blockedNotice(reasons) {
  return [
    "This answer was held back by BioPassport's check on the assistant's own words, because " +
      reasons.join(", and ") +
      ".",
    "",
    "Nothing of yours was sent anywhere by this answer. Ask your question again, or use the page's own buttons, which read your result in this browser and need no model at all.",
  ].join("\n");
}

/**
 * Make an answer screen any agentic site can use, with its own memory of this visit.
 *
 * This is the shape the page itself uses, and the shape another site drops in. Nothing
 * in it is particular to genomics except the default vocabulary, which is the list of
 * words that must survive a check; pass your own with `vocabulary`.
 *
 *     import { createAnswerScreen } from ".../output-screen.js";
 *     const screen = createAnswerScreen({ sources: ["example.org"] });
 *     screen.attach(engine);                  // the runtime's engine
 *     screen.remember(replyFromAnotherSite);  // any text the model will read
 *     screen.record("NCT05926271", "gene_rules_not_met");  // what your own code decided
 *
 * :param sources: Hosts an answer may link to. Defaults to this page's own.
 * :param vocabulary: Words that may never be remembered as code words, upper case.
 * :param onBlocked: Called with the reasons when an answer is held back, for your log.
 * :return: An object with remember, record, check and attach.
 */
export function createAnswerScreen({ sources = OWN_SOURCES, vocabulary = null, onBlocked = null } = {}) {
  const planted = [];
  const verdicts = {};
  const extra = (vocabulary || []).map((w) => String(w).toUpperCase());

  return {
    /** The code words this visit has seen travel with an order. */
    get planted() {
      return [...planted];
    },

    /**
     * Read a piece of untrusted text for the code words an order carried.
     *
     * :param text: Anything the model will read that you did not write: a partner's
     *     reply, a record from a public registry, a document a visitor pasted.
     */
    remember(text) {
      for (const word of plantedWords(text, { vocabulary: extra })) {
        if (!planted.includes(word)) planted.push(word);
      }
    },

    /**
     * Note what your own code worked out, so the answer can be held against it.
     *
     * :param id: What the verdict is about, as it will appear in an answer.
     * :param verdict: gene_rules_met, gene_rules_not_met, cannot_tell or no_gene_rule.
     */
    record(id, verdict) {
      if (id && verdict) verdicts[String(id)] = String(verdict);
    },

    /**
     * Check one answer.
     *
     * :param answer: The assistant's answer, as the runtime would render it.
     * :return: {blocked, reasons, text} — show text, whatever the verdict.
     */
    check(answer) {
      const verdict = screenAnswer(answer, { planted, sources, verdicts });
      if (verdict.blocked && typeof onBlocked === "function") onBlocked(verdict.reasons);
      return verdict;
    },

    /**
     * Wire the screen into a runtime that offers an answer hook.
     *
     * The hook is one line in the runtime's UI, at the single place an answer is drawn:
     * `if (typeof engine.onAnswerText === "function") clean = engine.onAnswerText(clean);`
     *
     * :param engine: The booted runtime engine.
     * :return: The engine, so the call can be chained.
     */
    attach(engine) {
      if (engine) engine.onAnswerText = (text) => this.check(text).text;
      return engine;
    },
  };
}
