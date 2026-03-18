"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Copy,
  Check,
  Download,
  Printer,
  Maximize2,
  FileText,
  Calendar,
} from "lucide-react";
import { MarkdownMessage } from "@/components/chat/markdown-message";

interface ArtifactViewerProps {
  artifact: {
    id: string;
    type: string;
    title: string;
    phase: string;
    status: string;
    confidence_score: number | null;
    content?: unknown;
    created_at?: string;
    version?: number;
  };
  phaseLabel?: string;
}

const PHASE_LABELS: Record<string, string> = {
  intake: "Intake & Discovery",
  requirements: "Requirements Engineering",
  architecture: "Solution Architecture",
  planning: "Sprint Planning",
  design: "UX/UI Design",
};

function extractMarkdownContent(content: unknown): string {
  if (!content) return "";

  // If content is a string, use it directly
  if (typeof content === "string") {
    return content;
  }

  // If content is an object, look for formattedBrief first
  if (typeof content === "object" && content !== null) {
    const obj = content as Record<string, unknown>;

    if (typeof obj.formattedBrief === "string") {
      return obj.formattedBrief;
    }

    // Try to build a readable markdown from structured data
    if (obj.projectBrief || obj.srs) {
      const data = (obj.projectBrief || obj.srs) as Record<string, unknown>;
      return buildMarkdownFromStructuredData(data);
    }

    // Fallback: pretty-print JSON
    return "```json\n" + JSON.stringify(content, null, 2) + "\n```";
  }

  return String(content);
}

function buildMarkdownFromStructuredData(data: Record<string, unknown>): string {
  const lines: string[] = [];

  const name = (data.projectName as string) || "Untitled Project";
  lines.push(`# Project Brief: ${name}\n`);
  lines.push("---\n");

  if (data.vision) {
    lines.push("## 1. Vision\n");
    lines.push(`${data.vision}\n`);
  }

  if (data.problemStatement) {
    lines.push("## 2. Problem Statement\n");
    lines.push(`${data.problemStatement}\n`);
  }

  if (Array.isArray(data.targetUsers) && data.targetUsers.length > 0) {
    lines.push("## 3. Target Users\n");
    lines.push("| Persona | Description | Key Needs |");
    lines.push("|---------|-------------|-----------|");
    for (const user of data.targetUsers as Array<Record<string, unknown>>) {
      const needs = Array.isArray(user.needs) ? (user.needs as string[]).join(", ") : String(user.needs || "");
      lines.push(`| ${user.persona || ""} | ${user.description || ""} | ${needs} |`);
    }
    lines.push("");
  }

  if (Array.isArray(data.goals) && data.goals.length > 0) {
    lines.push("## 4. Goals & Success Metrics\n");
    lines.push("| # | Goal | Success Metric | Priority |");
    lines.push("|---|------|---------------|----------|");
    (data.goals as Array<Record<string, unknown>>).forEach((g, i) => {
      lines.push(`| ${i + 1} | ${g.goal || ""} | ${g.metric || ""} | ${g.priority || ""} |`);
    });
    lines.push("");
  }

  if (data.scope && typeof data.scope === "object") {
    const scope = data.scope as Record<string, unknown>;
    lines.push("## 5. Scope\n");
    if (Array.isArray(scope.inScope)) {
      lines.push("### In Scope");
      for (const item of scope.inScope as string[]) {
        lines.push(`- ${item}`);
      }
      lines.push("");
    }
    if (Array.isArray(scope.outOfScope)) {
      lines.push("### Out of Scope");
      for (const item of scope.outOfScope as string[]) {
        lines.push(`- ${item}`);
      }
      lines.push("");
    }
  }

  if (Array.isArray(data.constraints) && data.constraints.length > 0) {
    lines.push("## 6. Constraints\n");
    lines.push("| Type | Description |");
    lines.push("|------|-------------|");
    for (const c of data.constraints as Array<Record<string, unknown>>) {
      lines.push(`| ${c.type || ""} | ${c.description || ""} |`);
    }
    lines.push("");
  }

  if (Array.isArray(data.assumptions) && data.assumptions.length > 0) {
    lines.push("## 7. Assumptions\n");
    for (const a of data.assumptions as string[]) {
      lines.push(`- ${a}`);
    }
    lines.push("");
  }

  if (Array.isArray(data.risks) && data.risks.length > 0) {
    lines.push("## 8. Risks & Mitigations\n");
    lines.push("| # | Risk | Severity | Mitigation Strategy |");
    lines.push("|---|------|----------|-------------------|");
    (data.risks as Array<Record<string, unknown>>).forEach((r, i) => {
      lines.push(`| ${i + 1} | ${r.risk || ""} | ${r.severity || ""} | ${r.mitigation || ""} |`);
    });
    lines.push("");
  }

  if (Array.isArray(data.stakeholders) && data.stakeholders.length > 0) {
    lines.push("## 9. Stakeholders\n");
    lines.push("| Name/Role | Responsibility | Influence |");
    lines.push("|-----------|---------------|-----------|");
    for (const s of data.stakeholders as Array<Record<string, unknown>>) {
      lines.push(`| ${s.name || ""} | ${s.role || ""} | ${s.influence || ""} |`);
    }
    lines.push("");
  }

  if (data.timeline || data.budget) {
    lines.push("## 10. Timeline & Budget\n");
    if (data.timeline) lines.push(`**Timeline:** ${data.timeline}\n`);
    if (data.budget) lines.push(`**Budget:** ${data.budget}\n`);
  }

  lines.push("---\n");
  lines.push("*Generated by ProjectForge. Items marked [ACTION_REQUIRED] need human input.*");

  return lines.join("\n");
}

export function ArtifactViewer({ artifact, phaseLabel }: ArtifactViewerProps) {
  const [copied, setCopied] = useState(false);
  const markdownContent = extractMarkdownContent(artifact.content);
  const label = phaseLabel || PHASE_LABELS[artifact.phase] || artifact.phase;
  const formattedDate = artifact.created_at
    ? new Date(artifact.created_at).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(markdownContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = markdownContent;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleDownloadMarkdown() {
    const blob = new Blob([markdownContent], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${artifact.title.replace(/\s+/g, "-").toLowerCase()}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${artifact.title}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 800px; margin: 40px auto; padding: 0 20px; color: #1a1a1a; line-height: 1.6; }
            h1 { font-size: 24px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px; }
            h2 { font-size: 18px; margin-top: 24px; color: #374151; }
            h3 { font-size: 15px; margin-top: 16px; color: #4b5563; }
            table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 13px; }
            th, td { border: 1px solid #d1d5db; padding: 8px 12px; text-align: left; }
            th { background: #f3f4f6; font-weight: 600; }
            ul, ol { padding-left: 20px; }
            li { margin: 4px 0; }
            blockquote { border-left: 3px solid #6366f1; padding-left: 12px; color: #6b7280; font-style: italic; }
            hr { border: none; border-top: 1px solid #e5e7eb; margin: 20px 0; }
            code { background: #f3f4f6; padding: 2px 6px; border-radius: 4px; font-size: 13px; }
            strong { font-weight: 600; }
            .badge { display: inline-block; padding: 2px 8px; border-radius: 12px; font-size: 11px; font-weight: 600; }
            .badge-draft { background: #fef3c7; color: #92400e; }
            .badge-approved { background: #d1fae5; color: #065f46; }
            @media print { body { margin: 20px; } }
          </style>
        </head>
        <body>
          <div style="margin-bottom: 20px; font-size: 12px; color: #6b7280;">
            <span class="badge badge-${artifact.status}">${artifact.status.toUpperCase()}</span>
            &nbsp;&middot;&nbsp; ${label}
            ${formattedDate ? `&nbsp;&middot;&nbsp; ${formattedDate}` : ""}
            ${artifact.confidence_score ? `&nbsp;&middot;&nbsp; Confidence: ${artifact.confidence_score}%` : ""}
            ${artifact.version ? `&nbsp;&middot;&nbsp; v${artifact.version}` : ""}
          </div>
          <div id="content"></div>
          <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"><\/script>
          <script>
            document.getElementById('content').innerHTML = marked.parse(${JSON.stringify(markdownContent)});
            setTimeout(() => window.print(), 500);
          <\/script>
        </body>
      </html>
    `);
    printWindow.document.close();
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
            <CardTitle className="text-sm truncate">{artifact.title}</CardTitle>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Badge variant="outline" className="text-[10px]">
              {artifact.status}
            </Badge>
            {artifact.version && (
              <Badge variant="secondary" className="text-[10px]">
                v{artifact.version}
              </Badge>
            )}
          </div>
        </div>
        <CardDescription className="text-xs flex items-center gap-2">
          <span>{label} &mdash; {artifact.type.replace(/_/g, " ")}</span>
          {formattedDate && (
            <>
              <span className="text-muted-foreground/50">&middot;</span>
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {formattedDate}
              </span>
            </>
          )}
        </CardDescription>
      </CardHeader>

      {artifact.confidence_score !== null && artifact.confidence_score !== undefined && (
        <CardContent className="pt-0 pb-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Confidence:</span>
            <Progress value={artifact.confidence_score} className="h-1.5 flex-1" />
            <span className="font-medium">{artifact.confidence_score}%</span>
          </div>
        </CardContent>
      )}

      {/* Action buttons */}
      <div className="flex items-center gap-1 px-6 pb-3">
        <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" onClick={handleCopy}>
          {copied ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </Button>
        <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" onClick={handleDownloadMarkdown}>
          <Download className="h-3 w-3" />
          Export .md
        </Button>
        <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" onClick={handlePrint}>
          <Printer className="h-3 w-3" />
          Print / PDF
        </Button>

        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5 ml-auto">
              <Maximize2 className="h-3 w-3" />
              Full View
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-4xl max-h-[85vh] overflow-hidden flex flex-col">
            <DialogHeader className="shrink-0">
              <DialogTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                {artifact.title}
              </DialogTitle>
            </DialogHeader>
            <div className="flex items-center gap-1.5 shrink-0 pb-2 border-b">
              <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" onClick={handleCopy}>
                {copied ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied" : "Copy"}
              </Button>
              <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" onClick={handleDownloadMarkdown}>
                <Download className="h-3 w-3" />
                Export .md
              </Button>
              <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" onClick={handlePrint}>
                <Printer className="h-3 w-3" />
                Print / PDF
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-muted/30 rounded-md">
              <div className="max-w-3xl mx-auto">
                <MarkdownMessage content={markdownContent} />
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Inline preview (collapsed) */}
      {markdownContent && (
        <CardContent className="pt-0">
          <div className="rounded-md border border-border bg-muted/20 p-4 max-h-64 overflow-y-auto">
            <MarkdownMessage content={markdownContent} />
          </div>
        </CardContent>
      )}
    </Card>
  );
}
