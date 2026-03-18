import { createServerSupabaseClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import type { ProjectPhase } from "@/types/database";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SC = any;

const PHASE_ORDER: ProjectPhase[] = [
  "intake",
  "requirements",
  "architecture",
  "planning",
  "design",
];

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ projectId: string; phase: string }> }
) {
  const { projectId, phase } = await params;
  const supabase: SC = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Approve current phase
  const { error: phaseError } = await supabase
    .from("project_phases")
    .update({
      status: "approved",
      approved_at: new Date().toISOString(),
      approved_by: user.id,
      completed_at: new Date().toISOString(),
    })
    .eq("project_id", projectId)
    .eq("phase", phase);

  if (phaseError) {
    return NextResponse.json({ error: phaseError.message }, { status: 500 });
  }

  // Advance project to next phase
  const currentIndex = PHASE_ORDER.indexOf(phase as ProjectPhase);
  if (currentIndex < PHASE_ORDER.length - 1) {
    const nextPhase = PHASE_ORDER[currentIndex + 1];

    await supabase
      .from("projects")
      .update({ current_phase: nextPhase })
      .eq("id", projectId);

    // Start the next phase
    await supabase
      .from("project_phases")
      .update({ status: "not_started" })
      .eq("project_id", projectId)
      .eq("phase", nextPhase);
  } else {
    // All phases complete
    await supabase
      .from("projects")
      .update({ status: "completed" })
      .eq("id", projectId);
  }

  // Audit log
  await supabase.from("audit_logs").insert({
    user_id: user.id,
    project_id: projectId,
    action: "approve_phase",
    entity_type: "project_phase",
    details: { phase },
  });

  return NextResponse.json({ success: true, approvedPhase: phase });
}
