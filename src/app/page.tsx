import { BrandLogo } from "@/components/brand-logo";
import { ArrowRight, ArrowUpRight, FileText, ListChecks, RotateCcw } from "lucide-react";
import stats from "../../data/stats.json";
import "./landing.css";

const steps = [
  { icon: FileText, title: "Paste your notice", text: "Add a suspension notice and check the details." },
  { icon: ListChecks, title: "Build your plan", text: "Use confirmed facts and lessons from past outcomes to draft a response." },
  { icon: RotateCcw, title: "Record the result", text: "Add the decision and documents sent so later drafts can use that history." },
];

export default function LandingPage() {
  return <main className="landing">
    <header className="landing-nav">
      <a className="landing-brand" href="/"><BrandLogo/></a>
      <nav aria-label="Main navigation"><a href="/how-it-works">How it works</a><a href="/sandbox">Sandbox</a>
        <a className="landing-nav-cta" href="/demo">Demo workspace <ArrowUpRight size={15}/></a></nav>
    </header>
    <section className="landing-hero">
      <div className="hero-copy">
        <div className="landing-kicker"><span/> SELLER APPEALS</div>
        <h1>Appeals that get smarter with every win and loss</h1>
        <p>A suspension can stop sales on affected listings the same day. In the sample, most rejected appeals were generic letters.</p>
        <a className="landing-cta" href="/demo">Try it with a sample suspension <ArrowRight size={18}/></a>
        <small>Explore the synthetic Demo workspace</small>
      </div>
      <div className="hero-illustration" aria-hidden="true">
        <div className="illustration-sheet">
          <div className="sheet-top"><span className="sheet-icon"><FileText size={19}/></span><span>APPEAL WORKSPACE</span></div>
          <div className="sheet-title">Plan of Action</div>
          <div className="sheet-line long"/><div className="sheet-line"/>
          <div className="sheet-divider"/>
          <div className="sheet-row"><span>01</span> Confirm the facts</div>
          <div className="sheet-row"><span>02</span> Review the plan</div>
          <div className="sheet-row"><span>03</span> Record the result</div>
        </div>
        <div className="sheet-caption"><span/> Review before submitting</div>
      </div>
    </section>
    <section className="landing-proof" aria-label="Sample data">
      <div><span className="proof-label">Sample data</span><p>Historical appeal outcomes in the synthetic dataset</p></div>
      <div className="proof-stat"><strong>{Math.round(stats.by_style.template.win_rate)}%</strong><span>Generic letters</span><small>{stats.by_style.template.reinstated} of {stats.by_style.template.total} reinstated</small></div>
      <div className="proof-stat"><strong>{Math.round(stats.by_style.structured.win_rate)}%</strong><span>Evidence-backed plans</span><small>{stats.by_style.structured.reinstated} of {stats.by_style.structured.total} reinstated</small></div>
    </section>
    <section className="landing-steps">
      <div className="landing-kicker">THE WORKFLOW</div><h2>From notice to next steps</h2>
      <div className="step-grid">{steps.map(({ icon: Icon, title, text }, index) => <article key={title}>
        <div className="step-top"><span><Icon size={21}/></span><small>0{index + 1}</small></div>
        <h3>{title}</h3><p>{text}</p>
      </article>)}</div>
    </section>
    <footer className="landing-footer"><span>reinstate</span><a href="/how-it-works">Powered by Hindsight memory <ArrowUpRight size={14}/></a></footer>
  </main>;
}
