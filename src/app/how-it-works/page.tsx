import { BrandLogo } from "@/components/brand-logo";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import "../landing.css";
import "./technical.css";

export default function HowItWorks() {
  return <main className="landing technical-page">
    <header className="landing-nav">
      <a className="landing-brand" href="/"><BrandLogo/></a>
      <nav aria-label="Main navigation"><a href="/demo">Demo workspace <ArrowUpRight size={14}/></a></nav>
    </header>
    <div className="technical-content">
      <a className="technical-back" href="/"><ArrowLeft size={15}/> Back to home</a>
      <div className="landing-kicker">TECHNICAL OVERVIEW</div>
      <h1>How Reinstate uses Hindsight</h1>
      <p className="technical-intro">Supabase stores records and files. Hindsight supplies the history and patterns used to inform a draft.</p>
      <section><h2>Separate banks</h2>
        <p>Demo uses its existing seller banks and <code>appeal-lessons</code>. Sandbox uses <code>sandbox-seller-&lt;slug&gt;</code> and <code>sandbox-lessons</code>. The workspace determines which banks the server uses.</p>
      </section>
      <section><h2>Each outcome goes to two banks</h2>
        <p>When an outcome is recorded, the server stores the record and retains a short outcome sentence in both the seller bank and the workspace lessons bank. It includes the result, appeal style and documents sent when available. The full letter is not retained as the outcome.</p>
      </section>
      <section><h2>Recall and reflect</h2>
        <p>Recall retrieves relevant seller history. Reflect queries the lessons bank for patterns for the suspension type and can return supporting memories. The draft uses these results alongside the current notice. Attempt-two requests can include Amazon's rejection message.</p>
        <p>Judge view exposes cited memory IDs and lets you compare drafts with history on and off. Results depend on the available history and model responses.</p>
      </section>
      <section><h2>Observations over time</h2>
        <p>Hindsight can consolidate retained facts into observations. The technical panel shows observations and, where available, their history or supporting facts. Consolidation can take time after an outcome is recorded.</p>
      </section>
      <section><h2>Why this isn't just vector search</h2>
        <p>Similarity search can find related text. Reinstate also asks Hindsight to summarize patterns across the lessons and uses consolidated observations to show what has changed. The returned sources help judges inspect the basis of a draft.</p>
      </section>
    </div>
    <footer className="landing-footer"><span>reinstate</span><a href="/demo">Explore the Demo workspace <ArrowUpRight size={14}/></a></footer>
  </main>;
}
