/* Open Food Facts integration — free, keyless, no ads.
 * Docs: https://world.openfoodfacts.org/data */
(function () {
  "use strict";

  const BASE = "https://world.openfoodfacts.org";

  function kcalPer100g(nutriments) {
    if (!nutriments) return null;
    if (typeof nutriments["energy-kcal_100g"] === "number") return Math.round(nutriments["energy-kcal_100g"]);
    if (typeof nutriments.energy_100g === "number") return Math.round(nutriments.energy_100g / 4.184);
    return null;
  }

  function mapProduct(p) {
    const kcal = kcalPer100g(p.nutriments);
    const servingKcal = kcalPer100g(p.nutriments) !== null && p.serving_quantity
      ? Math.round((kcalPer100g(p.nutriments) * p.serving_quantity) / 100)
      : null;
    return {
      barcode: p.code || null,
      name: p.product_name_en || p.product_name || p.generic_name || "",
      brand: p.brands || "",
      kcal100: kcal,
      servingKcal: servingKcal,
      servingSize: p.serving_size || null,
      quantity: p.quantity || null,
      image: p.image_front_small_url || null,
      nutriments: p.nutriments || null
    };
  }

  async function getByBarcode(code) {
    const res = await fetch(BASE + "/api/v2/product/" + encodeURIComponent(code) + ".json?fields=code,product_name,product_name_en,generic_name,brands,quantity,serving_quantity,serving_size,image_front_small_url,nutriments");
    if (!res.ok) throw new Error("OFF request failed (" + res.status + ")");
    const data = await res.json();
    if (data.status !== 1 || !data.product) return null;
    return mapProduct(data.product);
  }

  function mapSearchHit(h) {
    const nutriments = h.nutriments || {};
    const kcal = typeof nutriments["energy-kcal_100g"] === "number" ? Math.round(nutriments["energy-kcal_100g"]) : null;
    const brands = Array.isArray(h.brands) ? h.brands.join(", ") : (h.brands || "");
    return {
      barcode: h.code || null,
      name: h.product_name || h.product_name_en || "",
      brand: brands,
      kcal100: kcal,
      servingKcal: kcal !== null && h.serving_quantity ? Math.round((kcal * h.serving_quantity) / 100) : null,
      servingSize: h.serving_size || null,
      quantity: h.quantity || null,
      image: h.image_front_small_url || null,
      nutriments: nutriments
    };
  }

  async function search(query, limit) {
    limit = limit || 8;
    const url = "https://search.openfoodfacts.org/search?q=" + encodeURIComponent(query) +
      "&page_size=" + limit;
    const res = await fetch(url);
    if (!res.ok) throw new Error("OFF search failed (" + res.status + ")");
    const data = await res.json();
    return (data.hits || []).map(mapSearchHit).filter(function (p) { return p.kcal100 !== null && p.name; });
  }

  window.OpenFoodFacts = { getByBarcode: getByBarcode, search: search, kcalPer100g: kcalPer100g };
})();
