import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { healthRouter } from "./routes/health.routes";

export const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN.split(",").map((origin) => origin.trim()) }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/v1", (_req, res) => {
  res.status(200).json({
    name: "SpotlessRent API",
    version: "v1",
    documentation: "API documentation will be added in a later milestone."
  });
});

app.use("/api/v1/health", healthRouter);

app.use((_req, res) => {
  res.status(404).json({ success: false, error: "Route not found" });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  res.status(500).json({ success: false, error: "Internal server error" });
});
