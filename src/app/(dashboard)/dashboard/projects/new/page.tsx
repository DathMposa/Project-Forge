"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Loader2, ArrowLeft, Upload, FileText, X } from "lucide-react";
import Link from "next/link";
import { parseDocument, isSupportedFile, type ParsedDocument } from "@/lib/document-parser";

const INDUSTRIES = [
  "Healthcare",
  "Finance",
  "E-commerce",
  "Education",
  "SaaS",
  "Social Media",
  "Enterprise",
  "Gaming",
  "IoT",
  "Other",
];

const PROJECT_TYPES = [
  "Web Application",
  "Mobile Application",
  "API / Backend",
  "Full-Stack Application",
  "Desktop Application",
  "Data Platform",
  "AI/ML Product",
  "Other",
];

export default function NewProjectPage() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [industry, setIndustry] = useState("");
  const [projectType, setProjectType] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedDoc, setUploadedDoc] = useState<ParsedDocument | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          industry,
          project_type: projectType,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create project");
      }

      const project = await res.json();

      // If a document was uploaded, send it as the first chat message
      if (uploadedDoc) {
        const docHeader = `[UPLOADED DOCUMENT: ${uploadedDoc.filename} (${(uploadedDoc.sizeBytes / 1024).toFixed(1)}KB)]`;
        const docMessage = `${docHeader}\n\n${uploadedDoc.text}`;
        try {
          await fetch(`/api/projects/${project.id}/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: docMessage }),
          });
        } catch {
          // Non-blocking — project is created, doc will just not be pre-sent
          console.error("Failed to send uploaded document to chat");
        }
      }

      router.push(`/dashboard/projects/${project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  }

  return (
    <div className="p-6 max-w-2xl mx-auto flex-1 overflow-y-auto">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-6"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <Card>
        <CardHeader>
          <CardTitle>Create New Project</CardTitle>
          <CardDescription>
            Provide some basic information about your project. The AI agents
            will guide you through the rest.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-6">
            {error && (
              <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name">Project Name *</Label>
              <Input
                id="name"
                placeholder="e.g., HealthTrack Patient Portal"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Brief Description</Label>
              <Textarea
                id="description"
                placeholder="Describe your project idea in a few sentences..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
              />
            </div>

            <div className="space-y-2">
              <Label>Upload PRD or Concept Note (optional)</Label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.pdf,.docx"
                onChange={handleFileSelect}
                className="hidden"
              />
              {uploadedDoc ? (
                <div className="flex items-center gap-3 rounded-md border border-border bg-muted/50 px-4 py-3">
                  <FileText className="h-5 w-5 text-primary shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{uploadedDoc.filename}</p>
                    <p className="text-xs text-muted-foreground">
                      {(uploadedDoc.sizeBytes / 1024).toFixed(1)}KB &middot; {uploadedDoc.fileType.toUpperCase()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUploadedDoc(null)}
                    className="shrink-0 rounded-full p-1 hover:bg-background transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="flex w-full items-center justify-center gap-2 rounded-md border-2 border-dashed border-border px-4 py-6 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                >
                  {uploading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Upload className="h-5 w-5" />
                  )}
                  <span>{uploading ? "Parsing document..." : "Click to upload (.txt, .md, .pdf, .docx)"}</span>
                </button>
              )}
              {uploadError && (
                <p className="text-xs text-destructive">{uploadError}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Upload a PRD or concept note and the AI will extract project details automatically.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Industry</Label>
                <Select value={industry} onValueChange={setIndustry}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select industry" />
                  </SelectTrigger>
                  <SelectContent>
                    {INDUSTRIES.map((i) => (
                      <SelectItem key={i} value={i.toLowerCase()}>
                        {i}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Project Type</Label>
                <Select value={projectType} onValueChange={setProjectType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECT_TYPES.map((t) => (
                      <SelectItem key={t} value={t.toLowerCase()}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Project & Start Intake
            </Button>
          </CardContent>
        </form>
      </Card>
    </div>
  );
}
