/* Natural-language quantity parser for food descriptions (English + Hebrew).
 * Example: "שתי פרוסות לחם עם גבינה, קפה עם חלב" -> 3 estimated items. */
(function () {
  "use strict";

  const HE_NUMBERS = {
    "אפס": 0, "אחד": 1, "אחת": 1, "שניים": 2, "שתיים": 2, "שני": 2, "שתי": 2,
    "שלוש": 3, "שלושה": 3, "ארבע": 4, "ארבעה": 4, "חמש": 5, "חמישה": 5,
    "שש": 6, "שישה": 6, "שבע": 7, "שבעה": 7, "שמונה": 8, "תשע": 9, "תשעה": 9,
    "עשר": 10, "עשרה": 10, "עשרים": 20, "שלושים": 30, "ארבעים": 40,
    "חמישים": 50, "שישים": 60, "שבעים": 70, "שמונים": 80, "תשעים": 90,
    "חצי": 0.5, "רבע": 0.25, "שליש": 0.33
  };
  const EN_NUMBERS = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
    eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15,
    twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
    half: 0.5, quarter: 0.25, couple: 2, few: 3, dozen: 12, "a": 1, "an": 1
  };

  const UNITS = {
    g: { he: ["גרם", "גר'", "גר", "גר׳", "גר׳׳ר"], en: ["g", "gr", "gram", "grams", "gramme", "grammes"], factor: 1, exact: true },
    ml: { he: ["מל", "מ\"ל", "מ״ל", "מ׳ל"], en: ["ml", "milliliter", "milliliters"], factor: 1, exact: true },
    kg: { he: ["קילו", "ק\"ג", "ק״ג"], en: ["kg", "kilo", "kilos", "kilogram", "kilograms"], factor: 1000, exact: true },
    l: { he: ["ליטר", "ל"], en: ["l", "liter", "liters", "litre", "litres"], factor: 1000, exact: true },
    oz: { he: [], en: ["oz", "ounce", "ounces"], factor: 28.35, exact: true }
  };

  const PORTION_UNITS = {
    slice: { he: ["פרוסה", "פרוסות", "פרוס"], en: ["slice", "slices"] },
    piece: { he: ["יחידה", "יחידות", "יחיד"], en: ["piece", "pieces", "pc"] },
    cup: { he: ["כוס", "כוסות", "כוסות", "כוסית", "כוסיות"], en: ["cup", "cups"] },
    glass: { he: ["כוס", "כוסות"], en: ["glass", "glasses"] },
    tbsp: { he: ["כף", "כפות"], en: ["tbsp", "tablespoon", "tablespoons", "tbs"] },
    tsp: { he: ["כפית", "כפיות"], en: ["tsp", "teaspoon", "teaspoons"] },
    handful: { he: ["חופן", "חופנים"], en: ["handful", "handfuls"] },
    bowl: { he: ["קערה", "קערות", "צלוחית"], en: ["bowl", "bowls"] },
    portion: { he: ["מנה", "מנות"], en: ["portion", "portions", "serving", "servings"] },
    can: { he: ["פחית", "פחיות", "קופסה", "קופסאות"], en: ["can", "cans", "tin"] },
    bottle: { he: ["בקבוק", "בקבוקים"], en: ["bottle", "bottles"] },
    egg: { he: ["ביצה", "ביצים"], en: ["egg", "eggs"] },
    bar: { he: ["חטיף", "חטיפים"], en: ["bar", "bars"] },
    scoop: { he: ["כדור", "כדורים"], en: ["scoop", "scoops"] },
    medium: { he: ["בינוני", "בינונית"], en: ["medium"] },
    small: { he: ["קטן", "קטנה", "קטנים"], en: ["small"] },
    large: { he: ["גדול", "גדולה", "גדולים"], en: ["large", "big"] },
    fillet: { he: ["פילה", "פילת"], en: ["fillet", "fillets"] },
    square: { he: ["ריבוע", "ריבועים", "קובייה", "קוביות"], en: ["square", "squares"] },
    half: { he: ["חצי", "חצאי"], en: ["half", "halves"] }
  };

  const UNIT_ALIASES = {};
  Object.keys(UNITS).forEach(function (u) {
    UNIT_ALIASES[u] = u;
    UNITS[u].he.concat(UNITS[u].en).forEach(function (a) { UNIT_ALIASES[a] = u; });
  });
  const PORTION_ALIASES = {};
  Object.keys(PORTION_UNITS).forEach(function (u) {
    PORTION_ALIASES[u] = u;
    PORTION_UNITS[u].he.concat(PORTION_UNITS[u].en).forEach(function (a) { PORTION_ALIASES[a] = u; });
  });

  function normalize(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[\u0591-\u05C7]/g, "")
      .replace(/["'’׳״]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function toNumber(token) {
    if (/^\d+(\.\d+)?$/.test(token)) return parseFloat(token);
    if (/^\d+\/\d+$/.test(token)) {
      const p = token.split("/");
      return parseFloat(p[0]) / parseFloat(p[1]);
    }
    if (HE_NUMBERS[token] !== undefined) return HE_NUMBERS[token];
    if (EN_NUMBERS[token] !== undefined) return EN_NUMBERS[token];
    return null;
  }

  const SPLIT_RE = /[,;\n+&]| הו | וגם | עם | with | and | plus | together | יחד /g;
  function splitSegments(text) {
    const norm = " " + normalize(text) + " ";
    const parts = norm.split(SPLIT_RE);
    const out = [];
    parts.forEach(function (p) {
      p = p.replace(/\b(with|and|plus|עם)\b/g, " ").trim();
      if (p) out.push(p);
    });
    return out;
  }

  /* Generate simplified variants of a Hebrew/English phrase for matching
   * (strips common Hebrew prefix letters and plural endings). */
  function matchVariants(tokens) {
    const variants = [tokens.join(" ")];
    tokens.forEach(function (_, idx) {
      const copy = tokens.slice();
      copy[idx] = copy[idx].replace(/^[ובלכמש]/, "");
      variants.push(copy.join(" "));
    });
    return variants;
  }

  function findFood(phrase) {
    const tokens = phrase.split(" ").filter(Boolean);
    if (!tokens.length) return null;
    const variants = matchVariants(tokens);
    let best = null, bestScore = 0;
    window.FOODS.forEach(function (food) {
      const names = [food.en, food.he].map(normalize).concat((food.aliases || []).map(normalize));
      names.forEach(function (name) {
        variants.forEach(function (v) {
          let score = 0;
          if (v === name) score = name.length * 3 + 100;
          else if (name.length >= 3 && v.indexOf(name) !== -1) score = name.length * 3;
          else if (name.length >= 3 && name.indexOf(v) !== -1 && v.length >= 4) score = v.length * 2;
          if (score > bestScore) { bestScore = score; best = food; }
        });
      });
    });
    return bestScore >= 6 ? best : null;
  }

  function parseSegment(segment) {
    const tokens = segment.split(" ").filter(Boolean);
    let qty = 1, hasQty = false;
    let qtyWords = [];
    tokens.forEach(function (t) {
      const n = toNumber(t);
      if (n !== null) { qtyWords.push(t); }
    });
    if (qtyWords.length === 1) { qty = toNumber(qtyWords[0]); hasQty = true; }
    else if (qtyWords.length > 1) {
      /* "twenty two" / "עשרים ושתיים": sum if all are number words */
      const vals = qtyWords.map(toNumber);
      const allSmall = vals.every(function (v) { return v !== null && v <= 20; });
      qty = allSmall ? vals.reduce(function (a, b) { return a + b; }, 0) : vals[0];
      hasQty = true;
    }
    let unit = null, unitGramFactor = null, exact = false;
    tokens.forEach(function (t) {
      if (UNIT_ALIASES[t] && unit === null) {
        unit = UNIT_ALIASES[t];
        unitGramFactor = UNITS[unit].factor;
        exact = true;
      } else if (PORTION_ALIASES[t] && unit === null) {
        unit = PORTION_ALIASES[t];
      }
    });
    const foodTokens = tokens.filter(function (t) {
      return qtyWords.indexOf(t) === -1 && t !== unit && toNumber(t) === null;
    });
    const phrase = foodTokens.join(" ").trim();
    if (!phrase) return null;
    const food = findFood(phrase);
    if (!food) return { matched: false, text: segment, phrase: phrase };

    let grams;
    if (exact && unitGramFactor) {
      grams = qty * unitGramFactor;
    } else if (unit && food.units && food.units[unit]) {
      grams = qty * food.units[unit];
    } else if (unit === "medium" || unit === "small" || unit === "large" || unit === "piece" || unit === "half") {
      grams = qty * (food.units && (food.units[unit] || food.units.piece || food.units.portion) || food.defPortion);
    } else {
      grams = qty * food.defPortion;
    }
    grams = Math.round(grams);
    const kcal = Math.round((food.kcal100 * grams) / 100);
    const unitLabel = exact
      ? (unit === "g" || unit === "ml" ? grams + " " + unit : qty + " " + unit)
      : (unit ? qty + " " + unit : (grams + " g"));
    return {
      matched: true,
      text: segment,
      foodId: food.id,
      name: food.en,
      he: food.he,
      kcal: kcal,
      grams: grams,
      label: (qty !== 1 || unit ? unitLabel + " " : "") + food.en
    };
  }

  function parse(text) {
    const segments = splitSegments(text);
    const items = [], unmatched = [];
    segments.forEach(function (seg) {
      if (!seg) return;
      const res = parseSegment(seg);
      if (res === null) return;
      if (res.matched) items.push(res); else unmatched.push(res);
    });
    return { items: items, unmatched: unmatched, total: items.reduce(function (a, i) { return a + i.kcal; }, 0) };
  }

  window.FoodParser = { parse: parse, normalize: normalize, findFood: findFood };
})();
