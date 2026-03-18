import { createServerSupabaseClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Plus, FolderKanban } from "lucide-react";

const PHASE_LABELS: Record<string, string> = {
  intake: "Intake",
  requirements: "Requirements",
  architecture: "Architecture",
  planning: "Planning",
  design: "Design",
};

const PHASE_ORDER = ["intake", "requirements", "architecture", "planning", "design"];

function getPhaseProgress(currentPhase: string): number {
  const index = PHASE_ORDER.indexOf(currentPhase);
  return ((index + 1) / PHASE_ORDER.length) * 100;
}

export default async function ProjectsPage() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase: any = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: projects } = await supabase
    .from("projects")
    .select("*, project_phases (*)")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  return (
    <div className="p-6 space-y-6 flex-1 overflow-y-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Projects</h1>
          <p className="text-muted-foreground mt-1">
            Manage all your projects in one place.
          </p>
        </div>
        <Link href="/dashboard/projects/new">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            New Project
          </Button>
        </Link>
      </div>

      {projects && projects.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map(
            (project: {
              id: string;
              name: string;
              description: string | null;
              status: string;
              current_phase: string;
            }) => (
              <Link
                key={project.id}
                href={`/dashboard/projects/${project.id}`}
              >
                <Card className="h-full transition-shadow hover:shadow-md cursor-pointer">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">
                        {project.name}
                      </CardTitle>
                      <Badge
                        variant={
                          project.status === "active" ? "default" : "secondary"
                        }
                      >
                        {project.status}
                      </Badge>
                    </div>
                    <CardDescription className="line-clamp-2">
                      {project.description || "No description"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Phase</span>
                        <span className="font-medium">
                          {PHASE_LABELS[project.current_phase] ||
                            project.current_phase}
                        </span>
                      </div>
                      <Progress
                        value={getPhaseProgress(project.current_phase)}
                      />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )
          )}
        </div>
      ) : (
        <Card className="p-12 text-center">
          <FolderKanban className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold mb-2">No projects yet</h3>
          <p className="text-muted-foreground mb-4">
            Create your first project to get started with AI-powered SDLC
            automation.
          </p>
          <Link href="/dashboard/projects/new">
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Create Your First Project
            </Button>
          </Link>
        </Card>
      )}
    </div>
  );
}
