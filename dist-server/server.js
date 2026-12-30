// server.ts
import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import { GoogleGenAI } from "@google/genai";
var PORT = Number(process.env.PORT || 3e3);
var isProduction = process.env.NODE_ENV === "production";
function hasValidGeminiKey() {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== "MY_GEMINI_API_KEY" && key.length > 10);
}
function hasSupabaseServerConfig() {
  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const anon = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "").trim();
  return Boolean(url.startsWith("https://") && anon.length > 15);
}
function getGeminiClient() {
  if (!hasValidGeminiKey()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.get("/api/status", (_req, res) => {
    const geminiConfigured = hasValidGeminiKey();
    const supabaseConfigured = hasSupabaseServerConfig();
    res.json({
      school: "Government Girls High School, Okhli Mohla",
      mode: supabaseConfigured ? "supabase" : "demo",
      geminiConfigured,
      geminiModel: process.env.GEMINI_MODEL || "gemini-helium",
      supabaseConfigured,
      policies: {
        girlsOnlyStudents: true,
        femaleOnlyStaff: true,
        defaultMonthlyFeePkr: 20
      }
    });
  });
  app.post("/api/validate/enrollment", (req, res) => {
    const { type, gender, name, phone } = req.body ?? {};
    const errors = [];
    if (type !== "student" && type !== "teacher" && type !== "staff") {
      errors.push("Invalid profile type.");
    }
    if (String(gender ?? "").trim().toLowerCase() !== "female") {
      errors.push(
        type === "student" ? "Government Girls High School, Okhli Mohla enrolls female students only." : "School policy permits female teachers and female staff profiles only."
      );
    }
    if (!String(name ?? "").trim()) {
      errors.push("Full name is required.");
    }
    if (phone && !/^(\+92|92|0)?3\d{9}$|^0\d{2,3}\d{6,8}$/.test(String(phone).replace(/[\s-]/g, ""))) {
      errors.push("Enter a valid Pakistani phone number.");
    }
    if (errors.length > 0) {
      return res.status(400).json({ valid: false, errors });
    }
    return res.json({ valid: true, errors: [] });
  });
  app.post("/api/ai/analyze", async (req, res) => {
    try {
      const { scope, label, language, subjects, attendancePct, totalStudents } = req.body ?? {};
      if (!Array.isArray(subjects) || subjects.length === 0) {
        return res.status(400).json({
          error: "No recorded subject exam marks were provided for analysis."
        });
      }
      const sanitizedSubjects = subjects.slice(0, 16).map((s) => ({
        subject: String(s.subject ?? "").slice(0, 60),
        averagePct: Number(s.averagePct ?? s.percentage ?? 0),
        obtainedMarks: Number(s.obtainedMarks ?? 0),
        totalMarks: Number(s.totalMarks ?? 100)
      }));
      const targetLang = language === "ur" ? "Urdu" : "English";
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: "Gemini API is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets to enable live AI analysis.",
          code: "GEMINI_NOT_CONFIGURED"
        });
      }
      const model = process.env.GEMINI_MODEL || "gemini-helium";
      const prompt = [
        `You are an academic advisor for Government Girls High School, Okhli Mohla (a Pakistani girls high school).`,
        `Write the response in ${targetLang}.`,
        `Analyze ONLY the real performance data below. Do NOT invent any grades, marks, or attendance numbers.`,
        `Scope: ${scope === "class" ? "Class Summary" : "Individual Student"} \u2014 ${String(label ?? "").slice(0, 120)}`,
        scope === "class" ? `Students analyzed: ${Number(totalStudents || 0)}` : "",
        attendancePct !== void 0 ? `Recorded Attendance Rate: ${Number(attendancePct)}%` : "",
        `Recorded Subject Scores: ${JSON.stringify(sanitizedSubjects)}`,
        `Provide strictly a JSON object with keys: "summary" (2 concise sentences), "strongSubjects" (array of strings from the data), "weakSubjects" (array of strings from the data), and "recommendations" (array of 3 practical study actions).`
      ].filter(Boolean).join("\n");
      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        store: false,
        system_instruction: "Return concise, encouraging, factual educational guidance grounded strictly in the provided marks and attendance values.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              strongSubjects: { type: "array", items: { type: "string" } },
              weakSubjects: { type: "array", items: { type: "string" } },
              recommendations: { type: "array", items: { type: "string" } }
            },
            required: ["summary", "strongSubjects", "weakSubjects", "recommendations"]
          }
        }
      });
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return res.status(502).json({
          error: "The AI model returned an empty response. Please try again."
        });
      }
      const parsed = JSON.parse(rawText);
      return res.json({
        source: "gemini",
        model,
        analysis: parsed
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unexpected server error during AI analysis.";
      console.error("Gemini analyze error:", message);
      return res.status(500).json({
        error: "Unable to complete live Gemini analysis right now.",
        details: message
      });
    }
  });
  if (isProduction) {
    const distPath = path.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
    app.use("*", async (req, res, next) => {
      if (req.originalUrl.startsWith("/api")) return next();
      try {
        const indexPath = path.resolve(process.cwd(), "index.html");
        const template = fs.readFileSync(indexPath, "utf-8");
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SchoolMate AI server listening on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start SchoolMate AI server:", err);
  process.exit(1);
});
