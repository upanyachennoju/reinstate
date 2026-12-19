export function sellerRecommendation(text: string) {
  return text && !/\b(bank|banks|observation|observations|reflect|reflection|retain|retained|memory|memories)\b/i.test(text)
    ? text
    : "Review the notice and confirm the facts before submitting.";
}
