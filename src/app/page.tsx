import Link from "next/link";
import { Hammer, ArrowRight, Bot, FileText, Shield, Zap } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary">
              <Hammer className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold">ProjectForge</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-5xl px-6 py-24 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
          Ship Quality Software,{" "}
          <span className="text-primary">Faster</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          ProjectForge automates your software development lifecycle from
          project intake to UI/UX design. AI agents handle the heavy lifting
          while you stay in control.
        </p>
        <div className="mt-10 flex items-center justify-center gap-4">
          <Link
            href="/signup"
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Start a Project
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex h-11 items-center rounded-md border px-6 text-sm font-medium hover:bg-accent"
          >
            Sign In
          </Link>
        </div>
      </section>

      {/* Features */}
      <section className="border-t bg-muted/30 py-20">
        <div className="mx-auto max-w-5xl px-6">
          <h2 className="text-center text-2xl font-bold">
            AI Agents for Every Phase
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">
            Five specialized agents guide your project through a complete SDLC,
            producing production-ready artifacts at each step.
          </p>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Bot,
                title: "Intake Agent",
                desc: "Conducts structured discovery interviews and produces a comprehensive Project Brief.",
              },
              {
                icon: FileText,
                title: "Requirements Agent",
                desc: "Generates SRS documents, epics, and traceability matrices from approved briefs.",
              },
              {
                icon: Shield,
                title: "Architect Agent",
                desc: "Designs system architecture, ERDs, API specs, and technology selections.",
              },
              {
                icon: Zap,
                title: "UX Designer Agent",
                desc: "Creates user flows, wireframes, design tokens, and component inventories.",
              },
            ].map((feature) => (
              <div
                key={feature.title}
                className="rounded-lg border bg-card p-6"
              >
                <feature.icon className="h-8 w-8 text-primary mb-3" />
                <h3 className="font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  {feature.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-8">
        <div className="mx-auto max-w-5xl px-6 text-center text-sm text-muted-foreground">
          ProjectForge &mdash; AI-Powered SDLC Automation
        </div>
      </footer>
    </div>
  );
}
