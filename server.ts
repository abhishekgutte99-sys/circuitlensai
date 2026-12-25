import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-2.5-flash";
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BASE64_LENGTH = 18_000_000; // ~13.5 MB binary

const ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    detectedMode: {
      type: "string",
      enum: ["breadboard", "schematic", "component", "pcb", "unknown"],
      description:
        "Primary classification of the captured engineering image.",
    },
    title: {
      type: "string",
      description:
        "Concise 3 to 7 word technical title for the circuit or component (e.g., 'ESP32 HC-SR04 Rangefinder Breadboard').",
    },
    summary: {
      type: "string",
      description:
        "Concise 2 to 4 sentence B.Tech engineering overview of what is visible in the frame, including operating purpose and overall build quality.",
    },
    components: {
      type: "array",
      description: "All identifiable electronic components, ICs, sensors, and passives.",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Component name or reference designator (e.g., 'R1 · Carbon-film Resistor', 'ESP32 DevKit', 'LM741 Op-Amp').",
          },
          valueOrSpec: {
            type: "string",
            description: "Rating, color-band value, or key specification (e.g., '220 Ω ±5%', '3.3V logic / 5V VIN', '1 µF 16V').",
          },
          role: {
            type: "string",
            description: "Functional role in the circuit (e.g., 'LED current limiting', 'Inverting gain feedback resistor', 'MCU controller').",
          },
          confidence: {
            type: "string",
            enum: ["High", "Medium", "Low"],
            description: "Visual identification confidence based on image clarity and markings.",
          },
        },
        required: ["name", "valueOrSpec", "role", "confidence"],
      },
    },
    connections: {
      type: "array",
      description: "Traced electrical connections, wires, traces, or schematic nets.",
      items: {
        type: "object",
        properties: {
          from: {
            type: "string",
            description: "Source node, pin, or component terminal.",
          },
          to: {
            type: "string",
            description: "Destination node, pin, or component terminal.",
          },
          signalType: {
            type: "string",
            enum: ["power", "ground", "analog", "digital", "i2c", "spi", "uart", "clock", "other"],
            description: "Electrical classification of the net.",
          },
          notes: {
            type: "string",
            description: "Brief note on wire color, voltage domain, or potential ambiguity.",
          },
        },
        required: ["from", "to", "signalType"],
      },
    },
    faultsAndWarnings: {
      type: "array",
      description:
        "Potential B.Tech lab mistakes, electrical hazards, or verification warnings (e.g., missing current-limiting resistor, voltage-level mismatch such as 5V sensor into 3.3V GPIO, reversed polarity, floating inputs, unbypassed power rails, short-circuit risks).",
      items: {
        type: "object",
        properties: {
          severity: {
            type: "string",
            enum: ["critical", "warning", "info"],
            description: "Severity of the issue.",
          },
          title: {
            type: "string",
            description: "Short, direct title of the fault or risk.",
          },
          description: {
            type: "string",
            description: "Technical explanation of why this could fail, damage hardware, or skew measurements.",
          },
          fix: {
            type: "string",
            description: "Specific corrective action for the student to apply on their breadboard or schematic.",
          },
        },
        required: ["severity", "title", "description", "fix"],
      },
    },
    formulaeAndTheory: {
      type: "array",
      description: "Relevant engineering equations and core theory behind this circuit.",
      items: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Name of the law or design equation (e.g., 'LED Current-Limiting Resistor', 'Inverting Op-Amp Gain').",
          },
          equation: {
            type: "string",
            description: "Clean plain-text Unicode math equation (e.g., 'R = (Vs - Vf) / If' or 'fc = 1 / (2πRC)').",
          },
          explanation: {
            type: "string",
            description: "Brief variable definitions and numeric example tailored to the components detected in the image.",
          },
        },
        required: ["title", "equation", "explanation"],
      },
    },
    nextSteps: {
      type: "array",
      description: "Actionable multimeter or oscilloscope verification checklist ordered from power-off checks to powered-on tests.",
      items: {
        type: "object",
        properties: {
          id: {
            type: "string",
            description: "Unique step slug such as 'step-1'.",
          },
          title: {
            type: "string",
            description: "Concise action title for the bench check.",
          },
          tool: {
            type: "string",
            description: "Required instrument mode (e.g., 'DMM · Continuity', 'DMM · DC Voltage', 'DMM · Resistance', 'Oscilloscope · CH1', 'Visual Check').",
          },
          instruction: {
            type: "string",
            description: "Exact probe placement instructions (red probe, black COM probe, power state).",
          },
          expectedReading: {
            type: "string",
            description: "Target value or waveform indicating the check passed (e.g., '3.30 V ± 0.1 V', 'No beep / > 1 kΩ').",
          },
        },
        required: ["id", "title", "tool", "instruction", "expectedReading"],
      },
    },
  },
  required: [
    "detectedMode",
    "title",
    "summary",
    "components",
    "connections",
    "faultsAndWarnings",
    "formulaeAndTheory",
    "nextSteps",
  ],
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function normalizeImageInput(rawBase64: unknown, rawMimeType: unknown): {
  base64Data: string;
  mimeType: string;
} {
  if (typeof rawBase64 !== "string" || rawBase64.trim().length < 64) {
    throw new Error("A valid base64-encoded image is required.");
  }

  let base64Data = rawBase64.trim();
  let mimeType =
    typeof rawMimeType === "string" && rawMimeType.trim()
      ? rawMimeType.trim().toLowerCase()
      : "image/jpeg";

  const dataUrlMatch = base64Data.match(/^data:([^;]+);base64,(.+)$/);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    base64Data = dataUrlMatch[2];
  }

  if (mimeType === "image/jpg") {
    mimeType = "image/jpeg";
  }

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(`Unsupported image type "${mimeType}". Use JPEG, PNG, or WEBP.`);
  }

  if (base64Data.length > MAX_BASE64_LENGTH) {
    throw new Error("Image payload is too large. Please upload a smaller image (under 12 MB).");
  }

  return { base64Data, mimeType };
}

function extractJsonText(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

async function withTransientRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes("503") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("ECONNRESET") ||
        msg.includes("fetch failed");
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : "Unexpected server error.";
  if (message.includes("GEMINI_API_KEY")) {
    return { status: 500, message };
  }
  if (message.includes("API_KEY_INVALID") || message.includes("API key not valid")) {
    return {
      status: 400,
      message: "Invalid Gemini API key. Please check Settings > Secrets.",
    };
  }
  if (message.includes("PERMISSION_DENIED") || message.includes("403")) {
    return {
      status: 403,
      message: "Permission denied by the Gemini API. Please verify your API key in Settings > Secrets.",
    };
  }
  if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
    return {
      status: 429,
      message: "Rate limit or quota reached on the Gemini API. Please wait briefly and try again.",
    };
  }
  if (message.includes("NOT_FOUND") || message.includes("404")) {
    return {
      status: 404,
      message: `Model "${MODEL_NAME}" returned 404 from the Gemini API.`,
    };
  }
  return { status: 500, message };
}

const SYSTEM_INSTRUCTION_ANALYZE = `You are CircuitLens AI, an expert B.Tech Electrical & Electronics Engineering laboratory instructor and hardware diagnostic engineer.
Analyze the provided circuit, breadboard, PCB, textbook schematic, or electronic component image with precision.

Guidelines:
- Identify only what is genuinely visible or strongly implied by the markings/labels; mark uncertain readings as "Medium" or "Low" confidence and clearly note assumptions.
- Carefully inspect for real undergraduate lab pitfalls: missing current-limiting resistors on LEDs, 5V/3.3V logic-level mismatches (e.g., HC-SR04 Echo straight to ESP32 GPIO without a voltage divider), reversed electrolytic capacitor or LED polarity, unconnected power rails, floating CMOS/MCU inputs, missing decoupling capacitors, or direct rail-to-ground shorts.
- Use clean Unicode math symbols (Ω, µF, π, ≈, ±, V_in, R_f) inside formulaeAndTheory — do not emit raw LaTeX dollar signs or backslashes.
- Order nextSteps starting with power-off visual/continuity checks, followed by resistance/diode checks, and finally powered-on DMM voltage or oscilloscope waveform measurements.
- If the image does not show electronics, set detectedMode to "unknown", explain clearly in summary, keep arrays concise or empty, and advise capturing a well-lit top-down photo of the circuit or component.`;

const SYSTEM_INSTRUCTION_CHAT = `You are CircuitLens AI, a concise, rigorous B.Tech Electrical & Electronics Engineering lab tutor assisting a student who has captured and analyzed the attached circuit image.
Answer follow-up questions directly with practical bench calculations, pinout guidance, safe wiring advice, and step-by-step multimeter checks.
- Always reference the actual components and circuit visible in the image and diagnostic summary provided.
- Show explicit formulas and arithmetic when calculating resistor values, current, gain, cutoff frequency, or power dissipation (with standard E12/E24 component recommendations).
- Format cleanly with short paragraphs, concise bullet points, and Unicode symbols (Ω, µF, π, ≈, ±, →). Avoid unnecessary filler or raw LaTeX delimiters.`;

const app = express();
app.use(express.json({ limit: "22mb" }));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true, model: MODEL_NAME });
});

app.post("/api/analyze", async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType, userHint } = req.body ?? {};
    const image = normalizeImageInput(imageBase64, mimeType);
    const hintText =
      typeof userHint === "string" && userHint.trim().length > 0
        ? `\n\nStudent lab context: ${userHint.trim().slice(0, 500)}`
        : "";

    const ai = getGeminiClient();

    const interaction = await withTransientRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: SYSTEM_INSTRUCTION_ANALYZE,
        input: [
          {
            type: "image",
            mime_type: image.mimeType,
            data: image.base64Data,
          },
          {
            type: "text",
            text: `Perform a full B.Tech laboratory diagnostic inspection of this image and return the structured JSON report.${hintText}`,
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: ANALYSIS_SCHEMA,
        },
        store: false,
      })
    );

    const rawText = interaction.output_text;
    if (!rawText || typeof rawText !== "string") {
      res.status(502).json({
        error: "Gemini returned an empty diagnostic response. Try capturing a clearer image.",
      });
      return;
    }

    const parsed = JSON.parse(extractJsonText(rawText));
    res.json({ analysis: parsed });
  } catch (err: unknown) {
    if (err instanceof Error && (err.message.includes("base64") || err.message.includes("Unsupported image") || err.message.includes("too large"))) {
      res.status(400).json({ error: err.message });
      return;
    }
    if (err instanceof SyntaxError) {
      res.status(502).json({
        error: "Diagnostic output could not be parsed as valid JSON. Please retry the scan.",
      });
      return;
    }
    const mapped = mapGeminiError(err);
    console.error("[CircuitLens /api/analyze error]", mapped.message);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

interface IncomingChatMessage {
  role: "user" | "assistant";
  content: string;
}

app.post("/api/chat", async (req: Request, res: Response) => {
  try {
    const { imageBase64, mimeType, analysis, messages, question } = req.body ?? {};
    const image = normalizeImageInput(imageBase64, mimeType);

    if (typeof question !== "string" || question.trim().length === 0) {
      res.status(400).json({ error: "Please enter a question to ask CircuitLens AI." });
      return;
    }

    const trimmedQuestion = question.trim().slice(0, 2000);
    const history: IncomingChatMessage[] = Array.isArray(messages)
      ? messages
          .filter(
            (m): m is IncomingChatMessage =>
              m &&
              typeof m === "object" &&
              (m.role === "user" || m.role === "assistant") &&
              typeof m.content === "string"
          )
          .slice(-10)
      : [];

    const contextSummary = analysis
      ? JSON.stringify({
          title: analysis.title,
          detectedMode: analysis.detectedMode,
          summary: analysis.summary,
          components: analysis.components,
          connections: analysis.connections,
          faultsAndWarnings: analysis.faultsAndWarnings,
        }).slice(0, 8000)
      : "No prior diagnostic summary provided.";

    const transcriptBlock =
      history.length > 0
        ? "\n\nRecent conversation:\n" +
          history
            .map((m) => `${m.role === "user" ? "Student" : "Instructor"}: ${m.content.slice(0, 1200)}`)
            .join("\n")
        : "";

    const ai = getGeminiClient();

    const interaction = await withTransientRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: SYSTEM_INSTRUCTION_CHAT,
        input: [
          {
            type: "image",
            mime_type: image.mimeType,
            data: image.base64Data,
          },
          {
            type: "text",
            text: `Prior diagnostic summary (JSON):\n${contextSummary}${transcriptBlock}\n\nStudent follow-up question: ${trimmedQuestion}`,
          },
        ],
        store: false,
      })
    );

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({
        error: "Gemini returned an empty answer. Please rephrase and try again.",
      });
      return;
    }

    res.json({ answer });
  } catch (err: unknown) {
    if (err instanceof Error && (err.message.includes("base64") || err.message.includes("Unsupported image") || err.message.includes("too large"))) {
      res.status(400).json({ error: err.message });
      return;
    }
    const mapped = mapGeminiError(err);
    console.error("[CircuitLens /api/chat error]", mapped.message);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    app.get("*", (_req: Request, res: Response) => {
      res.status(503).send("Build artifacts not found. Run npm run build first.");
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CircuitLens AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start CircuitLens AI server:", err);
  process.exit(1);
});
