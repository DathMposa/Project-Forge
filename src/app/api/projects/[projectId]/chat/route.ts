import { createServerSupabaseClient } from "@/lib/supabase/server";
import { IntakeAgent, RequirementsAgent } from "@/lib/agents";
import type { AgentContext } from "@/lib/agents";
import type { AgentRole, ProjectPhase } from "@/types/database";
import { NextResponse } from "next/server";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SC = any;

function createAgent(role: AgentRole) {
  switch (role) {
    case "intake":
      return new IntakeAgent();
    case "requirements":
      return new RequirementsAgent();
    default:
      throw new Error(`Agent role "${role}" is not yet implemented`);
  }
}

function getAgentRoleForPhase(phase: ProjectPhase): AgentRole {
  const phaseToRole: Record<ProjectPhase, AgentRole> = {
    intake: "intake",
    requirements: "requirements",
    architecture: "architect",
    planning: "planner",
    design: "ux_designer",
  };
  return phaseToRole[phase];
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
  const { message, action } = body;

  // Fetch project with all related data
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select(
      `
      *,
      project_phases (*),
      artifacts (*),
      agent_sessions (*)
    `
    )
    .eq("id", projectId)
    .eq("user_id", user.id)
    .single();

  if (projectError || !project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const currentPhase = project.current_phase as ProjectPhase;
  const agentRole = getAgentRoleForPhase(currentPhase);

  // Get or create agent session
  let session = (project.agent_sessions as Array<Record<string, unknown>>)?.find(
    (s: Record<string, unknown>) =>
      s.agent_role === agentRole &&
      s.phase === currentPhase &&
      s.status === "active"
  );

  if (!session) {
    const { data: newSession, error: sessionError } = await supabase
      .from("agent_sessions")
      .insert({
        project_id: projectId,
        agent_role: agentRole,
        phase: currentPhase,
        messages: [],
        status: "active",
      })
      .select()
      .single();

    if (sessionError) {
      return NextResponse.json(
        { error: sessionError.message },
        { status: 500 }
      );
    }
    session = newSession;
  }

  if (!session) {
    return NextResponse.json({ error: "Failed to create session" }, { status: 500 });
  }

  // Build agent context
  const previousArtifacts: Record<string, unknown> = {};
  if (project.artifacts) {
    for (const artifact of project.artifacts as Array<Record<string, unknown>>) {
      previousArtifacts[artifact.type as string] = artifact.content;
    }
  }

  const context: AgentContext = {
    projectId,
    projectName: project.name,
    projectDescription: project.description || undefined,
    industry: project.industry || undefined,
    projectType: project.project_type || undefined,
    previousArtifacts,
    conversationHistory: ((session as Record<string, unknown>).messages as Array<{ role: "system" | "user" | "assistant"; content: string }>) || [],
  };

  try {
    const agent = createAgent(agentRole);
    let response;

    if (action === "generate_brief" && agentRole === "intake") {
      response = await (agent as IntakeAgent).generateProjectBrief(context);
    } else if (action === "generate_srs" && agentRole === "requirements") {
      response = await (agent as RequirementsAgent).generateSRS(context);
    } else {
      response = await agent.execute(context, message);
    }

    // Update session messages
    const s = session as Record<string, unknown>;
    const updatedMessages = [
      ...((s.messages as Array<Record<string, unknown>>) || []),
      { role: "user", content: message || action },
      { role: "assistant", content: response.content },
    ];

    await supabase
      .from("agent_sessions")
      .update({
        messages: updatedMessages,
        tokens_used:
          ((s.tokens_used as number) || 0) + response.tokensUsed.total,
        model_used: response.model,
      })
      .eq("id", s.id as string);

    // Update phase status if not already in progress
    await supabase
      .from("project_phases")
      .update({ status: "in_progress", started_at: new Date().toISOString() })
      .eq("project_id", projectId)
      .eq("phase", currentPhase)
      .eq("status", "not_started");

    // Auto-save artifact when a brief or SRS is generated
    if (
      (action === "generate_brief" || action === "generate_srs") &&
      (response.structuredData || response.formattedBrief)
    ) {
      const artifactType = action === "generate_brief" ? "project_brief" : "srs";
      const artifactTitle =
        action === "generate_brief"
          ? `Project Brief: ${project.name}`
          : `SRS: ${project.name}`;

      // Store both the formatted markdown and structured data
      const artifactContent = {
        formattedBrief: response.formattedBrief || null,
        structuredData: response.structuredData || null,
      };

      // Check if an artifact of this type already exists for this project
      const { data: existing } = await supabase
        .from("artifacts")
        .select("id, version")
        .eq("project_id", projectId)
        .eq("type", artifactType)
        .single();

      if (existing) {
        // Update existing artifact
        const newVersion = (existing.version || 1) + 1;
        await supabase
          .from("artifacts")
          .update({
            content: artifactContent,
            confidence_score: response.confidenceScore || null,
            version: newVersion,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id);

        // Create version record
        await supabase.from("artifact_versions").insert({
          artifact_id: existing.id,
          version: newVersion,
          content: artifactContent,
          change_summary: `Updated via ${action}`,
          created_by: user.id,
        });
      } else {
        // Create new artifact
        const { data: newArtifact } = await supabase
          .from("artifacts")
          .insert({
            project_id: projectId,
            phase: currentPhase,
            type: artifactType,
            title: artifactTitle,
            content: artifactContent,
            confidence_score: response.confidenceScore || null,
            version: 1,
            status: "draft",
          })
          .select()
          .single();

        if (newArtifact) {
          await supabase.from("artifact_versions").insert({
            artifact_id: newArtifact.id,
            version: 1,
            content: artifactContent,
            change_summary: "Initial generation",
            created_by: user.id,
          });

          await supabase.from("audit_logs").insert({
            user_id: user.id,
            project_id: projectId,
            action: "create",
            entity_type: "artifact",
            entity_id: newArtifact.id,
            details: { type: artifactType, title: artifactTitle },
          });
        }
      }
    }

    return NextResponse.json({
      message: response.content,
      formattedBrief: response.formattedBrief,
      structuredData: response.structuredData,
      artifacts: response.artifacts,
      followUpQuestions: response.followUpQuestions,
      confidenceScore: response.confidenceScore,
      tokensUsed: response.tokensUsed,
    });
  } catch (error) {
    console.error("Agent execution error:", error);
    return NextResponse.json(
      { error: "Failed to process request. Please try again." },
      { status: 500 }
    );
  }
}
