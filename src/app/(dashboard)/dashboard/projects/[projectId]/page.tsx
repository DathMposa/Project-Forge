"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator"
import {
  Send,
  Loader2,
  Bot,
  User,
  FileText,
  CheckCircle2,
  ArrowLeft,
  Paperclip,
  X,
  MessageSquare,
  Play,
  ChevronRight,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { MarkdownMessage } from "@/components/chat/markdown-message";
import { CopyButton } from "@/components/chat/copy-button";
import { ArtifactViewer } from "@/components/artifacts/artifact-viewer";
import { parseDocument, isSupportedFile, type ParsedDocument } from "@/lib/document-parser";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

interface ProjectData {
  id: string;
  name: string;
  description: string | null;
  current_phase: string;
  status: string;
  industry: string | null;
  project_type: string | null;
  project_phases: Array<{
    phase: string;
    status: string;
    started_at: string | null;
    completed_at: string | null;
  }>;
  artifacts: Array<{
    id: string;
    type: string;
    title: string;
    phase: string;
    status: string;
    confidence_score: number | null;
    content?: unknown;
    created_at?: string;
    version?: number;
  }>;
}

const PHASE_LABELS: Record<string, string> = {
  intake: "Intake & Discovery",
  requirements: "Requirements Engineering",
  architecture: "Solution Architecture",
  planning: "Sprint Planning",
  design: "UX/UI Design",
};

const PHASE_DESCRIPTIONS: Record<string, string> = {
  intake: "Gather project vision, problem statement, target users, goals, scope, and constraints to produce a comprehensive Project Brief.",
  requirements: "Analyze the Project Brief to extract functional and non-functional requirements, epics, and a traceability matrix.",
  architecture: "Design the solution architecture, technology stack, data models, and API specifications based on the requirements.",
  planning: "Break down epics into user stories, estimate effort, and create a sprint plan with milestones.",
  design: "Create user flows, wireframes, design tokens, and a component inventory for the user interface.",
};

const PHASE_ORDER = [
  "intake",
  "requirements",
  "architecture",
  "planning",
  "design",
];

const PHASE_GENERATE_ACTION: Record<string, string> = {
  intake: "generate_brief",
  requirements: "generate_srs",
  architecture: "generate_architecture",
  planning: "generate_plan",
  design: "generate_design",
};

const AGENT_NAMES: Record<string, string> = {
  intake: "Business Analyst Agent",
  requirements: "Requirements Engineer Agent",
  architecture: "Solution Architect Agent",
  planning: "Planner / Scrum Master Agent",
  design: "UX Designer Agent",
};

function getPhaseProgress(currentPhase: string): number {
  const index = PHASE_ORDER.indexOf(currentPhase);
  return ((index + 1) / PHASE_ORDER.length) * 100;
}

export default function ProjectDetailPage() {
  const params = useParams();
  const projectId = params.projectId as string;

  const [project, setProject] = useState<ProjectData | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingProject, setLoadingProject] = useState(true);
  const [uploadedDoc, setUploadedDoc] = useState<ParsedDocument | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [fullArtifacts, setFullArtifacts] = useState<Array<Record<string, unknown>>>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchProject();
    fetchArtifacts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  async function fetchProject() {
    try {
      const res = await fetch(`/api/projects/${projectId}`);
      if (res.ok) {
        const data = await res.json();
        setProject(data);

        // Load existing messages from agent sessions
        if (data.agent_sessions?.length > 0) {
          const activeSession = data.agent_sessions.find(
            (s: { status: string; phase: string }) =>
              s.status === "active" && s.phase === data.current_phase
          );
          if (activeSession?.messages) {
            setMessages(
              activeSession.messages.map(
                (m: { role: string; content: string }) => ({
                  ...m,
                  timestamp: new Date().toISOString(),
                })
              )
            );
          } else {
            setMessages([]);
          }
        }
      }
    } catch (err) {
      console.error("Failed to fetch project:", err);
    } finally {
      setLoadingProject(false);
    }
  }

  async function fetchArtifacts() {
    try {
      const res = await fetch(`/api/projects/${projectId}/artifacts`);
      if (res.ok) {
        const data = await res.json();
        setFullArtifacts(data);
      }
    } catch (err) {
      console.error("Failed to fetch artifacts:", err);
    }
  }

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    if (!isSupportedFile(file)) {
      setUploadError("Unsupported file type. Use .txt, .md, .pdf, or .docx");
      setTimeout(() => setUploadError(null), 4000);
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      const parsed = await parseDocument(file);
      setUploadedDoc(parsed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Failed to parse file");
      setTimeout(() => setUploadError(null), 4000);
    } finally {
      setUploading(false);
    }
  }, []);

  function clearUploadedDoc() {
    setUploadedDoc(null);
    setUploadError(null);
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if ((!input.trim() && !uploadedDoc) || sending) return;

    let userMessage = input.trim();
    let displayMessage = userMessage;

    if (uploadedDoc) {
      const docHeader = `[UPLOADED DOCUMENT: ${uploadedDoc.filename} (${(uploadedDoc.sizeBytes / 1024).toFixed(1)}KB)]`;
      userMessage = `${docHeader}\n\n${uploadedDoc.text}${userMessage ? `\n\n${userMessage}` : ""}`;
      displayMessage = `${docHeader}${displayMessage ? `\n\n${displayMessage}` : ""}`;
    }

    setInput("");
    setUploadedDoc(null);
    setSending(true);

    const newUserMsg: ChatMessage = {
      role: "user",
      content: displayMessage || "[Document uploaded]",
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, newUserMsg]);

    try {
      const res = await fetch(`/api/projects/${projectId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMessage }),
      });

      const data = await res.json();

      if (res.ok) {
        const assistantMsg: ChatMessage = {
          role: "assistant",
          content: data.message,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
        fetchProject();
        fetchArtifacts();
      } else {
        const errorMsg: ChatMessage = {
          role: "assistant",
          content: `Error: ${data.error || "Something went wrong. Please try again."}`,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, errorMsg]);
      }
    } catch {
      const errorMsg: ChatMessage = {
        role: "assistant",
        content: "Network error. Please check your connection and try again.",
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setSending(false);
    }
  }

  async function handleProceed() {
    if (!project || generating) return;
    setGenerating(true);

    try {
      const action = PHASE_GENERATE_ACTION[project.current_phase];

      // Step 1: Generate artifact for current phase
      const genRes = await fetch(`/api/projects/${projectId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      if (!genRes.ok) {
        const err = await genRes.json();
        throw new Error(err.error || "Failed to generate output");
      }

      const genData = await genRes.json();

      // Add the generated output to messages for visibility
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: genData.message,
          timestamp: new Date().toISOString(),
        },
      ]);

      // Step 2: Approve current phase and advance
      const approveRes = await fetch(
        `/api/projects/${projectId}/phases/${project.current_phase}/approve`,
        { method: "POST" }
      );

      if (!approveRes.ok) {
        throw new Error("Failed to approve phase");
      }

      // Step 3: Refresh everything
      setMessages([]);
      setChatOpen(false);
      await fetchProject();
      await fetchArtifacts();
    } catch (err) {
      console.error("Proceed failed:", err);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Error: ${err instanceof Error ? err.message : "Something went wrong. Please try again."}`,
          timestamp: new Date().toISOString(),
        },
      ]);
      setChatOpen(true);
    } finally {
      setGenerating(false);
    }
  }

  async function handleApproveAndContinue() {
    if (!project) return;
    setGenerating(true);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/phases/${project.current_phase}/approve`,
        { method: "POST" }
      );
      if (res.ok) {
        setMessages([]);
        setChatOpen(false);
        await fetchProject();
        await fetchArtifacts();
      }
    } catch (err) {
      console.error("Failed to approve phase:", err);
    } finally {
      setGenerating(false);
    }
  }

  // Derived state
  const currentPhaseArtifacts = fullArtifacts.filter(
    (a) => (a.phase as string) === project?.current_phase
  );
  const hasCurrentPhaseArtifact = currentPhaseArtifacts.length > 0;
  const allArtifacts = fullArtifacts;
  const hasConversation = messages.length > 0;

  if (loadingProject) {
    return (
      <div className="flex items-center justify-center flex-1">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="p-6 text-center">
        <p className="text-muted-foreground">Project not found.</p>
        <Link href="/dashboard">
          <Button variant="outline" className="mt-4">
            Back to Dashboard
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      {/* Header */}
      <div className="border-b p-4 shrink-0">
        <div className="flex items-center gap-4">
          <Link href="/dashboard">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold">{project.name}</h1>
              <Badge variant={project.status === "active" ? "default" : "secondary"}>
                {project.status}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {PHASE_LABELS[project.current_phase]} &mdash;{" "}
              {AGENT_NAMES[project.current_phase]}
            </p>
          </div>
          <div className="flex items-center gap-3 w-64">
            <Progress value={getPhaseProgress(project.current_phase)} />
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              Phase {PHASE_ORDER.indexOf(project.current_phase) + 1}/
              {PHASE_ORDER.length}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Main Content — Phase Dashboard */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6">
          <div className="max-w-3xl mx-auto space-y-6">

            {/* Current Phase Card */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary">
                    <Bot className="h-5 w-5 text-primary-foreground" />
                  </div>
                  <div className="flex-1">
                    <CardTitle className="text-base">
                      {AGENT_NAMES[project.current_phase]}
                    </CardTitle>
                    <CardDescription>
                      {PHASE_LABELS[project.current_phase]} &mdash; Phase{" "}
                      {PHASE_ORDER.indexOf(project.current_phase) + 1} of{" "}
                      {PHASE_ORDER.length}
                    </CardDescription>
                  </div>
                  {hasCurrentPhaseArtifact && (
                    <Badge className="bg-green-500/10 text-green-600 border-green-500/20">
                      <CheckCircle2 className="h-3 w-3 mr-1" />
                      Output Ready
                    </Badge>
                  )}
                  {generating && (
                    <Badge variant="secondary">
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      Generating...
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  {PHASE_DESCRIPTIONS[project.current_phase]}
                </p>

                {/* Action Buttons */}
                {!hasCurrentPhaseArtifact && (
                  <div className="flex flex-col gap-3">
                    {/* Upload & Chat row */}
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={generating || uploading}
                      >
                        {uploading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                        Upload Document
                      </Button>
                      <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => setChatOpen(true)}
                        disabled={generating}
                      >
                        <MessageSquare className="h-4 w-4" />
                        Answer Questions
                      </Button>
                    </div>

                    {/* Uploaded doc indicator */}
                    {uploadedDoc && (
                      <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
                        <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="truncate font-medium">{uploadedDoc.filename}</span>
                        <span className="text-muted-foreground shrink-0">
                          ({(uploadedDoc.sizeBytes / 1024).toFixed(1)}KB)
                        </span>
                        <button
                          type="button"
                          onClick={clearUploadedDoc}
                          className="ml-auto shrink-0 rounded-full p-0.5 hover:bg-background transition-colors"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    {uploadError && (
                      <p className="text-xs text-destructive">{uploadError}</p>
                    )}

                    {/* Proceed button */}
                    <Separator />
                    <Button
                      className="gap-2 w-full"
                      size="lg"
                      onClick={handleProceed}
                      disabled={generating}
                    >
                      {generating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                      {generating
                        ? "Generating Output..."
                        : hasConversation
                          ? "Proceed & Generate Output"
                          : "Proceed Without Changes"
                      }
                    </Button>
                    {hasConversation && (
                      <p className="text-xs text-muted-foreground text-center">
                        This will generate the phase artifact using your conversation data and advance to the next phase.
                      </p>
                    )}
                  </div>
                )}

                {/* Approve & Continue — shown when artifact is ready */}
                {hasCurrentPhaseArtifact && (
                  <div className="space-y-3">
                    <Separator />
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => setChatOpen(true)}
                      >
                        <MessageSquare className="h-4 w-4" />
                        Refine via Chat
                      </Button>
                      <Button
                        className="gap-2 flex-1"
                        size="lg"
                        onClick={handleApproveAndContinue}
                        disabled={generating}
                      >
                        {generating ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                        Approve & Continue to Next Phase
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground text-center">
                      Approving will lock this phase&apos;s output and feed it as input to the next phase&apos;s agent.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Current Phase Artifact */}
            {currentPhaseArtifacts.map((artifact) => (
              <ArtifactViewer
                key={artifact.id as string}
                artifact={{
                  id: artifact.id as string,
                  type: artifact.type as string,
                  title: artifact.title as string,
                  phase: artifact.phase as string,
                  status: artifact.status as string,
                  confidence_score: artifact.confidence_score as number | null,
                  content: artifact.content,
                  created_at: artifact.created_at as string | undefined,
                  version: artifact.version as number | undefined,
                }}
              />
            ))}

            {/* Previous Phase Artifacts */}
            {allArtifacts.filter((a) => (a.phase as string) !== project.current_phase).length > 0 && (
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  Previous Phase Outputs
                </h3>
                {allArtifacts
                  .filter((a) => (a.phase as string) !== project.current_phase)
                  .map((artifact) => (
                    <ArtifactViewer
                      key={artifact.id as string}
                      artifact={{
                        id: artifact.id as string,
                        type: artifact.type as string,
                        title: artifact.title as string,
                        phase: artifact.phase as string,
                        status: artifact.status as string,
                        confidence_score: artifact.confidence_score as number | null,
                        content: artifact.content,
                        created_at: artifact.created_at as string | undefined,
                        version: artifact.version as number | undefined,
                      }}
                    />
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* Chat Slide-Out Panel */}
        {chatOpen && (
          <div className="w-[420px] border-l bg-background flex flex-col shrink-0 min-h-0">
            {/* Chat Header */}
            <div className="flex items-center justify-between border-b px-4 py-3 shrink-0">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">
                  {AGENT_NAMES[project.current_phase]}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setChatOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Messages */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4" ref={scrollRef}>
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-center py-8">
                  <Bot className="h-10 w-10 text-muted-foreground mb-3" />
                  <p className="text-sm text-muted-foreground max-w-xs">
                    Ask questions or provide details about your project.
                    The agent will guide you through the{" "}
                    {PHASE_LABELS[project.current_phase]?.toLowerCase()} phase.
                  </p>
                </div>
              )}
              <div className="space-y-4">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    {msg.role === "assistant" && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary mt-1">
                        <Bot className="h-3.5 w-3.5 text-primary-foreground" />
                      </div>
                    )}
                    <div className="group/msg relative max-w-[85%]">
                      <div
                        className={`rounded-lg px-3 py-2 ${
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted"
                        }`}
                      >
                        {msg.role === "assistant" ? (
                          <MarkdownMessage content={msg.content} />
                        ) : (
                          <p className="text-sm whitespace-pre-wrap">
                            {msg.content}
                          </p>
                        )}
                      </div>
                      {msg.role === "assistant" && (
                        <div className="absolute -top-2 -right-2 opacity-0 group-hover/msg:opacity-100 transition-opacity">
                          <CopyButton
                            text={msg.content}
                            className="bg-background border border-border shadow-sm"
                            variant="outline"
                          />
                        </div>
                      )}
                    </div>
                    {msg.role === "user" && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary mt-1">
                        <User className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>
                ))}
                {sending && (
                  <div className="flex gap-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary">
                      <Bot className="h-3.5 w-3.5 text-primary-foreground" />
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-muted">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Chat Input */}
            <div className="border-t p-3 shrink-0 space-y-2">
              {uploadedDoc && (
                <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-1.5 text-xs">
                  <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate font-medium">{uploadedDoc.filename}</span>
                  <span className="text-muted-foreground shrink-0">
                    ({(uploadedDoc.sizeBytes / 1024).toFixed(1)}KB)
                  </span>
                  <button
                    type="button"
                    onClick={clearUploadedDoc}
                    className="ml-auto shrink-0 rounded-full p-0.5 hover:bg-background transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
              {uploadError && (
                <div className="text-xs text-destructive px-1">{uploadError}</div>
              )}
              <form onSubmit={sendMessage} className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending || uploading}
                  title="Upload document (.txt, .md, .pdf, .docx)"
                  className="shrink-0 h-9 w-9"
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Paperclip className="h-4 w-4" />
                  )}
                </Button>
                <Input
                  placeholder={uploadedDoc ? "Add a note (optional)..." : "Type your message..."}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={sending}
                  className="flex-1 h-9"
                />
                <Button
                  type="submit"
                  disabled={sending || (!input.trim() && !uploadedDoc)}
                  className="h-9 w-9"
                  size="icon"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </div>
          </div>
        )}

        {/* Phase Sidebar — Progress indicator only */}
        <div className="w-52 border-l bg-muted/30 p-4 overflow-auto shrink-0">
          <h3 className="font-semibold mb-4 text-sm">Phases</h3>
          <div className="space-y-1">
            {PHASE_ORDER.map((phase, idx) => {
              const phaseData = project.project_phases?.find(
                (p) => p.phase === phase
              );
              const isCurrent = project.current_phase === phase;
              const isCompleted = phaseData?.status === "approved";

              return (
                <div key={phase}>
                  <div
                    className={`flex items-center gap-3 rounded-md p-2 text-sm transition-colors ${
                      isCurrent
                        ? "bg-primary/10 font-medium text-foreground"
                        : isCompleted
                          ? "text-muted-foreground"
                          : "text-muted-foreground/50"
                    }`}
                  >
                    <div
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium ${
                        isCompleted
                          ? "bg-green-500 text-white"
                          : isCurrent
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <span className="text-xs">{PHASE_LABELS[phase]}</span>
                  </div>
                  {idx < PHASE_ORDER.length - 1 && (
                    <div className="ml-[19px] w-px h-2 bg-border" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Hidden file input (shared between dashboard and chat) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.pdf,.docx"
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );
}
