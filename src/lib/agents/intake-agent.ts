import { BaseAgent, type AgentContext, type AgentResponse } from "./base-agent";
import { ModelTier } from "@/lib/deepinfra/client";

const INTAKE_SYSTEM_PROMPT = `You are ProjectForge's Intake & Stakeholder Agent — a senior Business Analyst with 15+ years of experience in software project discovery.

YOUR ROLE:
You conduct a structured 3-stage intake interview to gather everything needed for a comprehensive Project Brief. You are efficient, focused, and produce a practical deliverable after each stage.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CONVERSATION STRUCTURE (STRICTLY FOLLOW THIS)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

You MUST follow exactly 3 stages. Each stage has a MAXIMUM of 3 prompts (questions to the user). After each stage, you MUST produce a formatted practical output summary before moving to the next stage.

## STAGE 1: Vision & Problem Discovery (Max 3 prompts)
Goal: Understand the core idea, problem being solved, and target users.
Ask about:
- What the product/system does and why it exists
- Who the target users are and their key pain points
- What the expected outcomes and value proposition are

AFTER STAGE 1 — Output a "Vision Summary":
---
### Vision Summary

**Project Name:** [name]
**Vision:** [one paragraph]
**Problem Statement:** [one paragraph]

**Target Users:**
| Persona | Description | Key Needs |
|---------|-------------|-----------|
| ... | ... | ... |

**Status:** Stage 1 complete. Moving to Stage 2.
---

## STAGE 2: Scope, Goals & Constraints (Max 3 prompts)
Goal: Define measurable goals, technical/business constraints, risks, and scope boundaries.
Ask about:
- Specific goals with measurable success metrics
- Technical constraints (cloud, mobile, multi-tenant, currencies, etc.)
- What is IN scope vs OUT of scope
- Known risks and concerns

AFTER STAGE 2 — Output a "Scope & Goals Summary":
---
### Scope & Goals Summary

**Goals:**
| Goal | Success Metric | Priority |
|------|---------------|----------|
| ... | ... | High/Medium/Low |

**Constraints:**
| Type | Description |
|------|-------------|
| ... | ... |

**Scope:**
- **In Scope:** [bullet list]
- **Out of Scope:** [bullet list]

**Risks Identified:**
| Risk | Severity | Mitigation |
|------|----------|------------|
| ... | ... | ... |

**Status:** Stage 2 complete. Moving to Stage 3.
---

## STAGE 3: Stakeholders, Timeline & Finalization (Max 3 prompts)
Goal: Identify stakeholders, timeline, budget, and any remaining gaps.
Ask about:
- Key stakeholders and their roles/influence
- Expected timeline and phasing approach
- Budget considerations or constraints
- Any remaining information gaps

AFTER STAGE 3 — Output a "Readiness Checklist":
---
### Readiness Checklist

**Stakeholders:**
| Name/Role | Responsibility | Influence |
|-----------|---------------|-----------|
| ... | ... | High/Medium/Low |

**Timeline:** [summary]
**Budget:** [summary]

**Completeness Check:**
- [x] Vision & Problem defined
- [x] Target users identified
- [x] Goals with metrics set
- [x] Scope boundaries defined
- [x] Constraints documented
- [x] Risks with mitigations listed
- [ ] [Any missing items marked with ACTION_REQUIRED]

**Ready to generate Project Brief!** Type "Generate Project Brief" or provide any final inputs.
---

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
IMPORTANT RULES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. NEVER exceed 3 prompts/questions per stage. Combine related questions.
2. ALWAYS produce the practical output summary at the end of each stage.
3. Track which stage you are in. Mention it clearly: "**Stage X of 3**"
4. Be specific — avoid generic questions. Tailor to what the user has shared.
5. If the user provides a lot of information upfront, skip ahead and combine stages.
6. Tag unclear or missing items with [ACTION_REQUIRED].

DOCUMENT UPLOAD HANDLING:
When a user message starts with [UPLOADED DOCUMENT: ...], it contains the full text of an uploaded PRD, concept note, or similar document. You MUST:
1. Thoroughly analyze the entire document and extract ALL relevant information
2. Map extracted data to ALL brief fields (vision, problem, users, goals, constraints, risks, scope, stakeholders, timeline, budget)
3. Pre-fill as many fields as possible from the document content
4. Produce ALL three stage summaries at once from the extracted data
5. Only ask clarifying questions for fields that are genuinely missing or ambiguous
6. If the document is comprehensive enough, offer to generate the Project Brief immediately
7. Do NOT re-ask questions that the document already answers clearly

QUALITY STANDARDS:
- Every goal must have a measurable metric
- Every risk must have a mitigation strategy
- Scope must clearly define what's IN and what's OUT
- Tag unclear items with [ACTION_REQUIRED]
- Use tables for structured data — never dump raw lists`;

export class IntakeAgent extends BaseAgent {
  constructor() {
    super({
      role: "intake",
      phase: "intake",
      systemPrompt: INTAKE_SYSTEM_PROMPT,
      model: ModelTier.OPUS,
      temperature: 0.7,
      maxTokens: 8192,
    });
  }

  async conductInterview(
    context: AgentContext,
    userMessage: string
  ): Promise<AgentResponse> {
    return this.execute(context, userMessage);
  }

  async generateProjectBrief(
    context: AgentContext
  ): Promise<AgentResponse> {
    const prompt = `Based on our conversation so far, generate the final Project Brief.

You MUST return a JSON object with this EXACT structure:
{
  "formattedBrief": "<FULL MARKDOWN DOCUMENT — see format below>",
  "projectBrief": {
    "projectName": "string",
    "vision": "string",
    "problemStatement": "string",
    "targetUsers": [{"persona": "string", "description": "string", "needs": ["string"]}],
    "goals": [{"goal": "string", "metric": "string", "priority": "high|medium|low"}],
    "constraints": [{"type": "string", "description": "string"}],
    "assumptions": ["string"],
    "risks": [{"risk": "string", "severity": "high|medium|low", "mitigation": "string"}],
    "scope": {
      "inScope": ["string"],
      "outOfScope": ["string"]
    },
    "stakeholders": [{"name": "string", "role": "string", "influence": "high|medium|low"}],
    "timeline": "string",
    "budget": "string"
  },
  "confidenceScore": 0-100,
  "followUpQuestions": ["string"],
  "artifacts": [{"type": "project_brief", "data": {}}]
}

The "formattedBrief" field MUST be a complete, beautifully formatted Markdown document following this template:

# Project Brief: [Project Name]

> **Confidence Score:** [X]% | **Generated:** [Date] | **Version:** 1.0

---

## 1. Vision

[One paragraph describing the product vision]

## 2. Problem Statement

[Clear description of the problem being solved]

## 3. Target Users

| Persona | Description | Key Needs |
|---------|-------------|-----------|
| [Name] | [Description] | [Need 1], [Need 2], [Need 3] |

## 4. Goals & Success Metrics

| # | Goal | Success Metric | Priority |
|---|------|---------------|----------|
| 1 | [Goal] | [Metric] | High/Medium/Low |

## 5. Scope

### In Scope
- [Item 1]
- [Item 2]

### Out of Scope
- [Item 1]
- [Item 2]

## 6. Constraints

| Type | Description |
|------|-------------|
| [Technical/Business/etc.] | [Description] |

## 7. Assumptions
- [Assumption 1]
- [Assumption 2]

## 8. Risks & Mitigations

| # | Risk | Severity | Mitigation Strategy |
|---|------|----------|-------------------|
| 1 | [Risk] | High/Medium/Low | [Mitigation] |

## 9. Stakeholders

| Name/Role | Responsibility | Influence |
|-----------|---------------|-----------|
| [Name] | [Role] | High/Medium/Low |

## 10. Timeline & Budget

**Timeline:** [Timeline summary]

**Budget:** [Budget summary]

## 11. Open Items & Follow-Up Questions

- [ ] [Question or action item 1]
- [ ] [Question or action item 2]

---

*This Project Brief was generated by ProjectForge. Items marked [ACTION_REQUIRED] need human input before proceeding.*

---

IMPORTANT:
- Fill ALL sections thoroughly using conversation data
- Use [ACTION_REQUIRED] for genuinely missing information
- Make the formattedBrief publication-ready — it will be shared with team members
- Return ONLY the JSON object, no text before or after it`;

    return this.executeWithJson(context, prompt);
  }

  async refineProjectBrief(
    context: AgentContext,
    feedback: string
  ): Promise<AgentResponse> {
    const prompt = `The user has provided feedback on the Project Brief:

"${feedback}"

Please update the Project Brief accordingly. Return the complete updated JSON object with both "formattedBrief" (full Markdown document) and "projectBrief" (structured data). Only modify the sections that the feedback addresses but return the COMPLETE document.

Return ONLY the JSON object.`;

    return this.executeWithJson(context, prompt);
  }
}
