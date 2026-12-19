import appeals from "../../data/appeals.json";
import notices from "../../data/notices.json";

const knownProducts = [...new Set([...appeals.map((item) => item.product), ...notices.map((item) => item.product)])];

export function validateTextGrounding(text: string, allowedAsin: string, allowedProduct: string, otherProducts: string[] = []) {
  const invalidAsins = [...new Set(text.match(/\bB0[A-Z0-9]{8}\b/gi) ?? [])]
    .filter((asin) => asin.toUpperCase() !== allowedAsin.toUpperCase());
  const withoutCurrent = allowedProduct ? text.toLowerCase().split(allowedProduct.toLowerCase()).join(" ") : text.toLowerCase();
  const invalidProducts = [...new Set([...knownProducts, ...otherProducts])]
    .filter((product) => product && product.toLowerCase() !== allowedProduct.toLowerCase() && withoutCurrent.toLowerCase().includes(product.toLowerCase()));
  return [
    ...(invalidAsins.length ? ["Remove every ASIN except the current case's ASIN."] : []),
    ...(invalidProducts.length ? ["Remove product names from other cases."] : []),
  ];
}
