import { z } from "zod";

export const factAnswerSchema = z.object({
  id: z.string().min(1).max(80),
  question: z.string().min(1).max(240),
  answer: z.string().max(2000),
});
export const factsSchema = z.array(factAnswerSchema).max(40);
export type FactAnswer = z.infer<typeof factAnswerSchema>;

const topics = [
  { id: "supplier_response", question: "What did the supplier say?", match: /supplier.*(?:said|confirm|respond)|contact.*supplier/i },
  { id: "stock_source", question: "Where did the stock come from?", match: /source|sourc|supplier|purchase|invoice/i },
  { id: "units_affected", question: "How many units were affected?", match: /unit|quantity|quantities|affected|inventory/i },
  { id: "actions_taken", question: "What actions have you already taken?", match: /action|inspect|check|audit|quarantin|remove|verify|review|train/i },
  { id: "dates", question: "On what dates did this happen?", match: /date|when|timeline/i },
];

export function factQuestions(actions: string[]): FactAnswer[] {
  const questions: FactAnswer[] = [];
  const covered = new Set<string>();
  function addTopic(topic: (typeof topics)[number]) {
    if (covered.has(topic.id)) return;
    covered.add(topic.id);
    questions.push({ id: topic.id, question: topic.question, answer: "" });
  }
  for (const action of actions.filter((item) => item.includes("[CONFIRM WITH SELLER]"))) {
    const topic = topics.find((item) => item.match.test(action));
    if (topic) addTopic(topic);
  }
  for (const topic of topics) addTopic(topic);
  return questions;
}
