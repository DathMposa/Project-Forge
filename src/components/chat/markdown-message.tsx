"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CopyButton } from "./copy-button";

interface MarkdownMessageProps {
  content: string;
}

function preprocessContent(raw: string): string {
  const trimmed = raw.trim();

  // Detect raw JSON: starts with { or [ and is valid JSON
  if ((trimmed.startsWith("{") || trimmed.startsWith("[")) && (trimmed.endsWith("}") || trimmed.endsWith("]"))) {
    try {
      const parsed = JSON.parse(trimmed);
      // Re-format with indentation and wrap in markdown fenced code block
      return "```json\n" + JSON.stringify(parsed, null, 2) + "\n```";
    } catch {
      // Not valid JSON, fall through
    }
  }

  // Detect JSON embedded in text: find JSON blocks not already fenced
  // Match content that has a mix of text + raw JSON object/array
  const jsonBlockRegex = /(?:^|\n)([\t ]*\{[\s\S]*?\n[\t ]*\})/g;
  let result = raw;
  let hasReplacement = false;

  const matches = [...raw.matchAll(jsonBlockRegex)];
  for (const match of matches) {
    const candidate = match[1].trim();
    // Skip if already inside a fenced code block
    const beforeMatch = raw.slice(0, match.index!);
    const fenceCount = (beforeMatch.match(/```/g) || []).length;
    if (fenceCount % 2 === 1) continue; // inside a fenced block

    try {
      const parsed = JSON.parse(candidate);
      const formatted = "```json\n" + JSON.stringify(parsed, null, 2) + "\n```";
      result = result.replace(candidate, formatted);
      hasReplacement = true;
    } catch {
      // Not valid JSON
    }
  }

  if (hasReplacement) return result;
  return raw;
}

export function MarkdownMessage({ content }: MarkdownMessageProps) {
  const processed = preprocessContent(content);

  return (
    <div className="text-sm prose-sm max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-lg font-bold mt-4 mb-2 first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-base font-bold mt-3 mb-1.5 first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-sm font-bold mt-2 mb-1 first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-4 mb-2 space-y-0.5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-4 mb-2 space-y-0.5">{children}</ol>
          ),
          li: ({ children }) => (
            <li className="leading-relaxed">{children}</li>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold">{children}</strong>
          ),
          em: ({ children }) => <em className="italic">{children}</em>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-primary/40 pl-3 my-2 text-muted-foreground italic">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-3 border-border" />,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-2 hover:text-primary/80"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto my-2 rounded-md border border-border">
              <table className="w-full text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-muted/50">{children}</thead>
          ),
          th: ({ children }) => (
            <th className="px-3 py-1.5 text-left font-semibold border-b border-border">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-1.5 border-b border-border/50">
              {children}
            </td>
          ),
          code: ({ className, children, ...props }) => {
            const match = /language-(\w+)/.exec(className || "");
            const isBlock = match || (typeof children === "string" && children.includes("\n"));

            if (isBlock) {
              const codeString = String(children).replace(/\n$/, "");
              const language = match ? match[1] : "";

              return (
                <div className="relative group/code my-2 rounded-md border border-border bg-muted/60 overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-1 border-b border-border/50 bg-muted/80">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                      {language || "code"}
                    </span>
                    <CopyButton
                      text={codeString}
                      className="h-6 w-6 opacity-0 group-hover/code:opacity-100 transition-opacity"
                    />
                  </div>
                  <pre className="overflow-x-auto p-3 text-xs leading-relaxed">
                    <code className={className} {...props}>
                      {codeString}
                    </code>
                  </pre>
                </div>
              );
            }

            return (
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-mono">
                {children}
              </code>
            );
          },
          pre: ({ children }) => {
            // The code component handles block rendering, so pre just passes through
            return <>{children}</>;
          },
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
}
