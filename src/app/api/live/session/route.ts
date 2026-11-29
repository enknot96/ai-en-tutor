import { MODELS } from "@/lib/ai/models";
import { GuardianSource } from "@/lib/articles/guardian";
import { getUser } from "@/lib/auth/get-user";
import { buildTutorInstructions } from "@/lib/lesson/instructions";
import { QUESTION_COUNT } from "@/lib/lesson/questions";
import { getProfile } from "@/lib/lesson/usage";

const MAX_SDP_LENGTH = 50_000;

// GPT-Live voice
const LIVE_VOICE = "marin";

// true: GPT-Live hands questions it cannot answer to a backend model with web search
// false: no backend. A session without a backend must not delegate, or the tutor waits forever
const ENABLE_SEARCH = true;

const BACKEND_PROMPT =
  "You are the research backend for an English conversation tutor. Search the web when needed. Reply in plain English in at most three short sentences that can be spoken aloud, with no lists, links or markdown.";

// GPT-Live has no response.create, so the tutor is told to speak first here
const GREETING_PROMPT =
  "Start the lesson now with the warm-up: one short greeting and one light small-talk question.";

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // GPT-Live costs about four times as much and its time is not counted, so only the owner with
  // the live override may use it
  const profile = await getProfile(user.id);
  if (profile?.engineOverride !== "live") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("OPENAI_API_KEY is not set");
    return Response.json({ error: "API Key is not set" }, { status: 500 });
  }

  const body = await request.json().catch(() => null);
  const { articleId, questions, sdp } = body ?? {};
  const validQuestions =
    Array.isArray(questions) &&
    questions.length === QUESTION_COUNT &&
    questions.every((q) => typeof q === "string");
  const validSdp = typeof sdp === "string" && sdp.length > 0 && sdp.length <= MAX_SDP_LENGTH;
  if (typeof articleId !== "string" || !validQuestions || !validSdp) {
    return Response.json({ error: "Invalid lesson" }, { status: 400 });
  }

  let instructions: string;
  try {
    const article = await new GuardianSource().getArticle(articleId);
    instructions = buildTutorInstructions(article, questions, ENABLE_SEARCH);
  } catch (e) {
    console.error("article fetch failed:", e instanceof Error ? e.message : "unknown");
    return Response.json({ error: "Failed to load article" }, { status: 502 });
  }

  // The browser's SDP offer goes through this server because the project API key must stay here
  const res = await fetch("https://api.openai.com/v1/live/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      session: {
        model: MODELS.live,
        instructions,
        audio: { output: { voice: LIVE_VOICE } },
        // undefined is dropped by JSON.stringify, which leaves the session without a backend
        delegation: ENABLE_SEARCH
          ? {
              type: "responses",
              responses: {
                model: MODELS.liveBackend,
                instructions: BACKEND_PROMPT,
                tools: [{ type: "web_search" }],
                tool_choice: "auto",
              },
            }
          : undefined,
        input: [
          {
            type: "message",
            role: "developer",
            content: [{ type: "input_text", text: GREETING_PROMPT }],
          },
        ],
      },
      transport: { type: "webrtc", sdp },
    }),
  });

  if (!res.ok) {
    console.error("live session request failed", res.status, await res.text());
    return Response.json({ error: "Failed to create live session" }, { status: 502 });
  }

  const data = await res.json();
  const answer = data?.transport?.sdp;
  if (typeof answer !== "string") {
    console.error("live session response has no sdp answer");
    return Response.json({ error: "Failed to create live session" }, { status: 502 });
  }
  return Response.json({ sdp: answer });
}
