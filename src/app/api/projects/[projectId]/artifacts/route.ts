import { createServerSupabaseClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SC = any;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const { projectId } = await params;
  const supabase: SC = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: artifacts, error } = await supabase
    .from("artifacts")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(artifacts);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const { projectId } = await params;
  const supabase: SC = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { phase, type, title, content, confidence_score } = body;

  // Create the artifact
  const { data: artifact, error } = await supabase
    .from("artifacts")
    .insert({
      project_id: projectId,
      phase,
      type,
      title,
      content,
      confidence_score,
      version: 1,
      status: "draft",
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Create initial version record
  await supabase.from("artifact_versions").insert({
    artifact_id: artifact.id,
    version: 1,
    content,
    change_summary: "Initial generation",
    created_by: user.id,
  });

  // Log the action
  await supabase.from("audit_logs").insert({
    user_id: user.id,
    project_id: projectId,
    action: "create",
    entity_type: "artifact",
    entity_id: artifact.id,
    details: { type, title },
  });

  return NextResponse.json(artifact, { status: 201 });
}
